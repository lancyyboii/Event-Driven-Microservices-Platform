package middleware

import (
	"net/http"
	"strconv"
	"sync"
	"time"

	"github.com/gin-gonic/gin"

	"product-service/pkg/logger"
)

// RateLimiter implements token bucket rate limiting
type RateLimiter struct {
	tokens    int
	maxTokens int
	refillRate time.Duration
	lastRefill time.Time
	mutex     sync.Mutex
}

// NewRateLimiter creates a new rate limiter
func NewRateLimiter(maxTokens int, refillRate time.Duration) *RateLimiter {
	return &RateLimiter{
		tokens:     maxTokens,
		maxTokens:  maxTokens,
		refillRate: refillRate,
		lastRefill: time.Now(),
	}
}

// Allow checks if a request is allowed
func (rl *RateLimiter) Allow() bool {
	rl.mutex.Lock()
	defer rl.mutex.Unlock()

	now := time.Now()
	elapsed := now.Sub(rl.lastRefill)

	// Refill tokens based on elapsed time
	tokensToAdd := int(elapsed / rl.refillRate)
	if tokensToAdd > 0 {
		rl.tokens = min(rl.maxTokens, rl.tokens+tokensToAdd)
		rl.lastRefill = now
	}

	if rl.tokens > 0 {
		rl.tokens--
		return true
	}

	return false
}

// RateLimitMiddleware handles rate limiting
type RateLimitMiddleware struct {
	limiters map[string]*RateLimiter
	mutex    sync.RWMutex
	logger   *logger.Logger
	maxTokens int
	refillRate time.Duration
}

// NewRateLimitMiddleware creates a new rate limit middleware
func NewRateLimitMiddleware(maxTokens int, refillRate time.Duration, logger *logger.Logger) *RateLimitMiddleware {
	return &RateLimitMiddleware{
		limiters:   make(map[string]*RateLimiter),
		logger:     logger,
		maxTokens:  maxTokens,
		refillRate: refillRate,
	}
}

// RateLimit middleware that limits requests per IP
func (rlm *RateLimitMiddleware) RateLimit() gin.HandlerFunc {
	return func(c *gin.Context) {
		clientIP := c.ClientIP()
		
		// Get or create rate limiter for this IP
		rlm.mutex.RLock()
		limiter, exists := rlm.limiters[clientIP]
		rlm.mutex.RUnlock()

		if !exists {
			rlm.mutex.Lock()
			// Double-check after acquiring write lock
			if limiter, exists = rlm.limiters[clientIP]; !exists {
				limiter = NewRateLimiter(rlm.maxTokens, rlm.refillRate)
				rlm.limiters[clientIP] = limiter
			}
			rlm.mutex.Unlock()
		}

		if !limiter.Allow() {
			rlm.logger.WithRequestID(c.GetString("request_id")).
				WithField("client_ip", clientIP).
				WithField("method", c.Request.Method).
				WithField("path", c.Request.URL.Path).
				Warn("Rate limit exceeded")

			c.Header("X-RateLimit-Limit", strconv.Itoa(rlm.maxTokens))
			c.Header("X-RateLimit-Remaining", "0")
			c.Header("X-RateLimit-Reset", strconv.FormatInt(time.Now().Add(rlm.refillRate).Unix(), 10))

			c.JSON(http.StatusTooManyRequests, gin.H{
				"error":   "rate_limit_exceeded",
				"message": "Too many requests",
			})
			c.Abort()
			return
		}

		// Add rate limit headers
		rlm.mutex.RLock()
		remaining := limiter.tokens
		rlm.mutex.RUnlock()

		c.Header("X-RateLimit-Limit", strconv.Itoa(rlm.maxTokens))
		c.Header("X-RateLimit-Remaining", strconv.Itoa(remaining))
		c.Header("X-RateLimit-Reset", strconv.FormatInt(time.Now().Add(rlm.refillRate).Unix(), 10))

		c.Next()
	}
}

// UserRateLimit middleware that limits requests per authenticated user
func (rlm *RateLimitMiddleware) UserRateLimit() gin.HandlerFunc {
	return func(c *gin.Context) {
		userID := c.GetString("user_id")
		if userID == "" {
			// Fall back to IP-based rate limiting for unauthenticated users
			rlm.RateLimit()(c)
			return
		}

		// Get or create rate limiter for this user
		rlm.mutex.RLock()
		limiter, exists := rlm.limiters[userID]
		rlm.mutex.RUnlock()

		if !exists {
			rlm.mutex.Lock()
			// Double-check after acquiring write lock
			if limiter, exists = rlm.limiters[userID]; !exists {
				limiter = NewRateLimiter(rlm.maxTokens, rlm.refillRate)
				rlm.limiters[userID] = limiter
			}
			rlm.mutex.Unlock()
		}

		if !limiter.Allow() {
			rlm.logger.WithRequestID(c.GetString("request_id")).
				WithField("user_id", userID).
				WithField("method", c.Request.Method).
				WithField("path", c.Request.URL.Path).
				Warn("User rate limit exceeded")

			c.Header("X-RateLimit-Limit", strconv.Itoa(rlm.maxTokens))
			c.Header("X-RateLimit-Remaining", "0")
			c.Header("X-RateLimit-Reset", strconv.FormatInt(time.Now().Add(rlm.refillRate).Unix(), 10))

			c.JSON(http.StatusTooManyRequests, gin.H{
				"error":   "rate_limit_exceeded",
				"message": "Too many requests",
			})
			c.Abort()
			return
		}

		// Add rate limit headers
		rlm.mutex.RLock()
		remaining := limiter.tokens
		rlm.mutex.RUnlock()

		c.Header("X-RateLimit-Limit", strconv.Itoa(rlm.maxTokens))
		c.Header("X-RateLimit-Remaining", strconv.Itoa(remaining))
		c.Header("X-RateLimit-Reset", strconv.FormatInt(time.Now().Add(rlm.refillRate).Unix(), 10))

		c.Next()
	}
}

// CleanupExpiredLimiters removes old rate limiters to prevent memory leaks
func (rlm *RateLimitMiddleware) CleanupExpiredLimiters() {
	ticker := time.NewTicker(time.Hour)
	go func() {
		for range ticker.C {
			rlm.mutex.Lock()
			now := time.Now()
			for key, limiter := range rlm.limiters {
				// Remove limiters that haven't been used for more than 1 hour
				if now.Sub(limiter.lastRefill) > time.Hour {
					delete(rlm.limiters, key)
				}
			}
			rlm.mutex.Unlock()
		}
	}()
}

// Helper function for min
func min(a, b int) int {
	if a < b {
		return a
	}
	return b
}