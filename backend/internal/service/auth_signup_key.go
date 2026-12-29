package service

import (
	"context"
	"fmt"
	"slices"

	dbent "github.com/Wei-Shaw/sub2api/ent"
	"github.com/Wei-Shaw/sub2api/ent/apikey"
	"github.com/Wei-Shaw/sub2api/ent/group"
	"github.com/Wei-Shaw/sub2api/ent/userallowedgroup"
)

const signupGPTKeyName = "GPT · Codex"

// Only registration calls this helper. A failed key insert must roll back the
// new identity and its group grant, including when an invitation owns the tx.
func (s *AuthService) createSignupUser(ctx context.Context, user *User, create func(context.Context, *User) error) error {
	if s.cfg == nil || s.cfg.Default.SignupGPTGroupID == 0 {
		return create(ctx, user)
	}
	groupID := s.cfg.Default.SignupGPTGroupID
	var keyID int64
	err := s.withSignupTx(ctx, func(ctx context.Context, client *dbent.Client) error {
		g, err := client.Group.Query().Where(
			group.IDEQ(groupID), group.DeletedAtIsNil(), group.StatusEQ(StatusActive),
			group.PlatformEQ(PlatformOpenAI), group.SubscriptionTypeEQ(SubscriptionTypeStandard),
		).Select(group.FieldIsExclusive).Only(ctx)
		if err != nil {
			return fmt.Errorf("load active standard OpenAI signup group %d: %w", groupID, err)
		}
		if (g.IsExclusive || user.RestrictPublicGroups) && !slices.Contains(user.AllowedGroups, groupID) {
			user.AllowedGroups = append(user.AllowedGroups, groupID)
		}
		if err := create(ctx, user); err != nil {
			return err
		}
		key, err := generateAPIKey(s.cfg.Default.APIKeyPrefix)
		if err != nil {
			return err
		}
		issued, err := client.APIKey.Create().SetUserID(user.ID).SetGroupID(groupID).
			SetName(signupGPTKeyName).SetStatus(StatusActive).SetKey(key).Save(ctx)
		if err != nil {
			return fmt.Errorf("issue signup GPT key: %w", err)
		}
		keyID = issued.ID
		return nil
	})
	if err == nil {
		user.SignupAPIKeyID = keyID
	}
	return err
}

// Pending OAuth flows can fail after the initial signup transaction commits.
// Remove only the grant and key issued to that partial account.
func (s *AuthService) deleteIncompleteSignup(ctx context.Context, userID int64) error {
	if s.cfg == nil || s.cfg.Default.SignupGPTGroupID == 0 {
		return s.userRepo.Delete(ctx, userID)
	}
	groupID := s.cfg.Default.SignupGPTGroupID
	return s.withSignupTx(ctx, func(ctx context.Context, client *dbent.Client) error {
		if _, err := client.APIKey.Delete().Where(
			apikey.UserIDEQ(userID), apikey.GroupIDEQ(groupID), apikey.NameEQ(signupGPTKeyName),
		).Exec(ctx); err != nil {
			return fmt.Errorf("remove signup key: %w", err)
		}
		if _, err := client.UserAllowedGroup.Delete().Where(
			userallowedgroup.UserIDEQ(userID), userallowedgroup.GroupIDEQ(groupID),
		).Exec(ctx); err != nil {
			return fmt.Errorf("remove signup group grant: %w", err)
		}
		return s.userRepo.Delete(ctx, userID)
	})
}

func (s *AuthService) withSignupTx(ctx context.Context, fn func(context.Context, *dbent.Client) error) error {
	if tx := dbent.TxFromContext(ctx); tx != nil {
		return fn(ctx, tx.Client())
	}
	if s.entClient == nil {
		return ErrServiceUnavailable
	}
	tx, err := s.entClient.Tx(ctx)
	if err != nil {
		return fmt.Errorf("begin signup: %w", err)
	}
	defer func() { _ = tx.Rollback() }()
	if err := fn(dbent.NewTxContext(ctx, tx), tx.Client()); err != nil {
		return err
	}
	if err := tx.Commit(); err != nil {
		return fmt.Errorf("commit signup: %w", err)
	}
	return nil
}
