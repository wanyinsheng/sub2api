//go:build unit

package service_test

import (
	"context"
	"errors"
	"testing"

	dbent "github.com/Wei-Shaw/sub2api/ent"
	"github.com/Wei-Shaw/sub2api/ent/apikey"
	"github.com/Wei-Shaw/sub2api/internal/config"
	"github.com/Wei-Shaw/sub2api/internal/service"
	"github.com/stretchr/testify/require"
)

func signupKeyFixture(t *testing.T) (*service.AuthService, *config.Config, *dbent.Client) {
	t.Helper()
	_, repo, client := newAuthServiceWithEnt(t, nil, nil)
	g := client.Group.Create().SetName("GPT").SetPlatform(service.PlatformOpenAI).
		SetIsExclusive(true).SetSubscriptionType(service.SubscriptionTypeStandard).SaveX(t.Context())
	cfg := &config.Config{
		JWT:     config.JWTConfig{Secret: "test-only-signup-key", ExpireHour: 1},
		Default: config.DefaultConfig{SignupGPTGroupID: g.ID, APIKeyPrefix: "test-", UserConcurrency: 2},
	}
	settings := service.NewSettingService(&authIdentitySettingRepoStub{
		values: map[string]string{service.SettingKeyRegistrationEnabled: "true"},
	}, cfg)
	return service.NewAuthService(client, repo, nil, nil, cfg, settings, nil, nil, nil, nil, nil, nil, nil), cfg, client
}

func TestSignupGPTKey(t *testing.T) {
	ctx := t.Context()
	svc, cfg, client := signupKeyFixture(t)
	_, user, err := svc.Register(ctx, "new@example.com", "signup-test")
	require.NoError(t, err)
	issued := client.APIKey.Query().Where(apikey.UserIDEQ(user.ID)).OnlyX(ctx)
	require.Equal(t, issued.ID, user.SignupAPIKeyID)
	require.Equal(t, cfg.Default.SignupGPTGroupID, *issued.GroupID)
	require.Equal(t, service.StatusActive, issued.Status)
	require.Regexp(t, "^test-[0-9a-f]{64}$", issued.Key)
	require.Zero(t, user.Balance)
	_, again, err := svc.Login(ctx, user.Email, "signup-test")
	require.NoError(t, err)
	require.Zero(t, again.SignupAPIKeyID)
	require.Contains(t, again.AllowedGroups, *issued.GroupID)
	_, _, err = svc.Register(ctx, user.Email, "signup-test")
	require.ErrorIs(t, err, service.ErrEmailExists)
	require.Equal(t, 1, client.APIKey.Query().CountX(ctx))

	_, other, err := svc.LoginOrRegisterOAuth(ctx, "second@example.com", "second")
	require.NoError(t, err)
	second := client.APIKey.Query().Where(apikey.UserIDEQ(other.ID)).OnlyX(ctx)
	require.Equal(t, second.ID, other.SignupAPIKeyID)
	require.NotEqual(t, issued.Key, second.Key)
	_, _, err = svc.LoginOrRegisterOAuth(ctx, "second@example.com", "second")
	require.NoError(t, err)
	require.Equal(t, 2, client.APIKey.Query().CountX(ctx))
}

func TestSignupGPTKeyRollback(t *testing.T) {
	svc, _, client := signupKeyFixture(t)
	ctx := t.Context()
	client.APIKey.Use(func(dbent.Mutator) dbent.Mutator {
		return dbent.MutateFunc(func(context.Context, dbent.Mutation) (dbent.Value, error) {
			return nil, errors.New("simulated key insert failure")
		})
	})
	_, _, err := svc.Register(ctx, "failure@example.com", "signup-test")
	require.ErrorIs(t, err, service.ErrServiceUnavailable)
	require.Zero(t, client.User.Query().CountX(ctx))
	require.Zero(t, client.UserAllowedGroup.Query().CountX(ctx))
	require.Zero(t, client.AuthIdentity.Query().CountX(ctx))
	require.Zero(t, client.APIKey.Query().CountX(ctx))
}

func TestSignupGPTKeyPendingOAuthRollback(t *testing.T) {
	svc, _, client := signupKeyFixture(t)
	ctx := t.Context()
	_, existing, err := svc.Register(ctx, "existing@example.com", "signup-test")
	require.NoError(t, err)
	_, pending, err := svc.LoginOrRegisterOAuth(ctx, "pending@example.com", "pending")
	require.NoError(t, err)
	require.NoError(t, svc.RollbackOAuthEmailAccountCreation(ctx, pending.ID, ""))
	require.Equal(t, existing.ID, client.User.Query().OnlyX(ctx).ID)
	require.Equal(t, existing.SignupAPIKeyID, client.APIKey.Query().OnlyX(ctx).ID)
	require.Equal(t, existing.ID, client.UserAllowedGroup.Query().OnlyX(ctx).UserID)
}

func TestSignupGPTKeyGroupValidation(t *testing.T) {
	svc, cfg, client := signupKeyFixture(t)
	ctx := t.Context()
	id := cfg.Default.SignupGPTGroupID
	for _, mutate := range []*dbent.GroupUpdateOne{
		client.Group.UpdateOneID(id).SetPlatform(service.PlatformAnthropic),
		client.Group.UpdateOneID(id).SetPlatform(service.PlatformOpenAI).SetStatus(service.StatusDisabled),
		client.Group.UpdateOneID(id).SetStatus(service.StatusActive).SetSubscriptionType(service.SubscriptionTypeSubscription),
	} {
		mutate.SaveX(ctx)
		_, _, err := svc.Register(ctx, "guard@example.com", "signup-test")
		require.ErrorIs(t, err, service.ErrServiceUnavailable)
	}
	cfg.Default.SignupGPTGroupID = id + 1
	_, _, err := svc.Register(ctx, "guard@example.com", "signup-test")
	require.ErrorIs(t, err, service.ErrServiceUnavailable)
	require.Zero(t, client.User.Query().CountX(ctx))
	cfg.Default.SignupGPTGroupID = 0
	_, user, err := svc.Register(ctx, "legacy@example.com", "signup-test")
	require.NoError(t, err)
	require.Zero(t, user.SignupAPIKeyID)
	require.Zero(t, client.APIKey.Query().CountX(ctx))
}
