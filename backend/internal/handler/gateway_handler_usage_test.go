package handler

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/Wei-Shaw/sub2api/internal/server/middleware"
	"github.com/Wei-Shaw/sub2api/internal/service"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/require"
)

func TestUsageUnrestrictedIncludesWeeklyWindowStart(t *testing.T) {
	gin.SetMode(gin.TestMode)
	recorder := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(recorder)
	c.Request = httptest.NewRequest(http.MethodGet, "/v1/usage", nil)

	weeklyWindowStart := time.Date(2026, time.July, 13, 0, 30, 0, 0, time.FixedZone("UTC+8", 8*60*60))
	c.Set(string(middleware.ContextKeySubscription), &service.UserSubscription{
		WeeklyWindowStart: &weeklyWindowStart,
	})

	handler := &GatewayHandler{}
	handler.usageUnrestricted(
		c,
		context.Background(),
		&service.APIKey{Group: &service.Group{
			Name:             "Weekly plan",
			SubscriptionType: service.SubscriptionTypeSubscription,
		}},
		middleware.AuthSubject{},
		nil,
		nil,
		nil,
	)

	require.Equal(t, http.StatusOK, recorder.Code)
	var response struct {
		Unit         string `json:"unit"`
		Subscription struct {
			WeeklyWindowStart *time.Time `json:"weekly_window_start"`
		} `json:"subscription"`
	}
	require.NoError(t, json.Unmarshal(recorder.Body.Bytes(), &response))
	require.Equal(t, "积分", response.Unit)
	require.NotNil(t, response.Subscription.WeeklyWindowStart)
	require.True(t, weeklyWindowStart.Equal(*response.Subscription.WeeklyWindowStart))
}

func TestUsageQuotaLimitedReportsPoints(t *testing.T) {
	gin.SetMode(gin.TestMode)
	recorder := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(recorder)
	h := &GatewayHandler{}
	h.usageQuotaLimited(c, context.Background(), &service.APIKey{
		Status: service.StatusAPIKeyActive, Quota: 540, QuotaUsed: 15,
	}, nil, nil, nil)

	require.Equal(t, http.StatusOK, recorder.Code)
	var response struct {
		Unit      string  `json:"unit"`
		Remaining float64 `json:"remaining"`
		Quota     struct {
			Unit string `json:"unit"`
		} `json:"quota"`
	}
	require.NoError(t, json.Unmarshal(recorder.Body.Bytes(), &response))
	require.Equal(t, "积分", response.Unit)
	require.Equal(t, response.Unit, response.Quota.Unit)
	require.Equal(t, 525.0, response.Remaining)
}

type usageRateLimitRepo struct{ service.APIKeyRepository }

func (usageRateLimitRepo) GetRateLimitData(context.Context, int64) (*service.APIKeyRateLimitData, error) {
	now := time.Now()
	return &service.APIKeyRateLimitData{Usage5h: 1.25, Window5hStart: &now}, nil
}

func TestUsageRateLimitOnlyReportsPoints(t *testing.T) {
	gin.SetMode(gin.TestMode)
	recorder := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(recorder)
	c.Request = httptest.NewRequest(http.MethodGet, "/v1/usage", nil)
	c.Set(string(middleware.ContextKeyUser), middleware.AuthSubject{UserID: 42})
	c.Set(string(middleware.ContextKeyAPIKey), &service.APIKey{
		ID: 1, Status: service.StatusAPIKeyActive, RateLimit5h: 5,
	})
	h := &GatewayHandler{
		apiKeyService: service.NewAPIKeyService(usageRateLimitRepo{}, nil, nil, nil, nil, nil, nil),
	}
	h.Usage(c)

	require.Equal(t, http.StatusOK, recorder.Code)
	var response struct {
		Unit       string `json:"unit"`
		RateLimits []struct {
			Remaining float64 `json:"remaining"`
		} `json:"rate_limits"`
	}
	require.NoError(t, json.Unmarshal(recorder.Body.Bytes(), &response))
	require.Equal(t, "积分", response.Unit)
	require.Len(t, response.RateLimits, 1)
	require.Equal(t, 3.75, response.RateLimits[0].Remaining)
}

type usageWalletRepo struct{ service.UserRepository }

func (usageWalletRepo) GetByID(_ context.Context, id int64) (*service.User, error) {
	return &service.User{ID: id, Balance: 12.34}, nil
}

func (usageWalletRepo) GetUserAvatar(context.Context, int64) (*service.UserAvatar, error) {
	return nil, nil
}

func TestUsageUnrestrictedReportsWalletPoints(t *testing.T) {
	gin.SetMode(gin.TestMode)
	recorder := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(recorder)
	c.Request = httptest.NewRequest(http.MethodGet, "/v1/usage", nil)
	c.Set(string(middleware.ContextKeyUser), middleware.AuthSubject{UserID: 42})
	c.Set(string(middleware.ContextKeyAPIKey), &service.APIKey{ID: 1, Status: service.StatusAPIKeyActive})
	h := &GatewayHandler{
		userService: service.NewUserService(usageWalletRepo{}, nil, nil, nil),
	}
	h.Usage(c)

	require.Equal(t, http.StatusOK, recorder.Code)
	var response struct {
		Unit      string  `json:"unit"`
		Balance   float64 `json:"balance"`
		Remaining float64 `json:"remaining"`
	}
	require.NoError(t, json.Unmarshal(recorder.Body.Bytes(), &response))
	require.Equal(t, "积分", response.Unit)
	require.Equal(t, 12.34, response.Balance)
	require.Equal(t, response.Balance, response.Remaining)
}
