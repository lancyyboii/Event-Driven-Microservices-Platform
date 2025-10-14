package handlers

import (
	"context"
	"encoding/json"
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/graphql-go/graphql"
	"github.com/platform/analytics-service/internal/models"
	"github.com/platform/analytics-service/internal/services"
	"github.com/sirupsen/logrus"
)

type GraphQLHandler struct {
	analyticsService   *services.AnalyticsService
	aggregationService *services.AggregationService
	logger             *logrus.Logger
	schema             graphql.Schema
}

func NewGraphQLHandler(analyticsService *services.AnalyticsService, aggregationService *services.AggregationService, logger *logrus.Logger) *GraphQLHandler {
	handler := &GraphQLHandler{
		analyticsService:   analyticsService,
		aggregationService: aggregationService,
		logger:             logger,
	}

	schema, err := handler.createSchema()
	if err != nil {
		logger.WithError(err).Fatal("Failed to create GraphQL schema")
	}
	handler.schema = schema

	return handler
}

func (h *GraphQLHandler) createSchema() (graphql.Schema, error) {
	// Define GraphQL types
	eventLogType := graphql.NewObject(graphql.ObjectConfig{
		Name: "EventLog",
		Fields: graphql.Fields{
			"id":        &graphql.Field{Type: graphql.String},
			"eventType": &graphql.Field{Type: graphql.String},
			"service":   &graphql.Field{Type: graphql.String},
			"userId":    &graphql.Field{Type: graphql.String},
			"data":      &graphql.Field{Type: graphql.String},
			"timestamp": &graphql.Field{Type: graphql.DateTime},
		},
	})

	userAnalyticsType := graphql.NewObject(graphql.ObjectConfig{
		Name: "UserAnalytics",
		Fields: graphql.Fields{
			"id":           &graphql.Field{Type: graphql.String},
			"userId":       &graphql.Field{Type: graphql.String},
			"totalOrders":  &graphql.Field{Type: graphql.Int},
			"totalSpent":   &graphql.Field{Type: graphql.Float},
			"lastActivity": &graphql.Field{Type: graphql.DateTime},
			"createdAt":    &graphql.Field{Type: graphql.DateTime},
			"updatedAt":    &graphql.Field{Type: graphql.DateTime},
		},
	})

	productAnalyticsType := graphql.NewObject(graphql.ObjectConfig{
		Name: "ProductAnalytics",
		Fields: graphql.Fields{
			"id":          &graphql.Field{Type: graphql.String},
			"productId":   &graphql.Field{Type: graphql.String},
			"totalViews":  &graphql.Field{Type: graphql.Int},
			"totalOrders": &graphql.Field{Type: graphql.Int},
			"revenue":     &graphql.Field{Type: graphql.Float},
			"createdAt":   &graphql.Field{Type: graphql.DateTime},
			"updatedAt":   &graphql.Field{Type: graphql.DateTime},
		},
	})

	orderAnalyticsType := graphql.NewObject(graphql.ObjectConfig{
		Name: "OrderAnalytics",
		Fields: graphql.Fields{
			"id":        &graphql.Field{Type: graphql.String},
			"orderId":   &graphql.Field{Type: graphql.String},
			"userId":    &graphql.Field{Type: graphql.String},
			"total":     &graphql.Field{Type: graphql.Float},
			"status":    &graphql.Field{Type: graphql.String},
			"createdAt": &graphql.Field{Type: graphql.DateTime},
			"updatedAt": &graphql.Field{Type: graphql.DateTime},
		},
	})

	analyticsOverviewType := graphql.NewObject(graphql.ObjectConfig{
		Name: "AnalyticsOverview",
		Fields: graphql.Fields{
			"totalUsers":       &graphql.Field{Type: graphql.Int},
			"activeUsers":      &graphql.Field{Type: graphql.Int},
			"totalOrders":      &graphql.Field{Type: graphql.Int},
			"totalRevenue":     &graphql.Field{Type: graphql.Float},
			"averageOrderValue": &graphql.Field{Type: graphql.Float},
			"conversionRate":   &graphql.Field{Type: graphql.Float},
		},
	})

	revenueMetricsType := graphql.NewObject(graphql.ObjectConfig{
		Name: "RevenueMetrics",
		Fields: graphql.Fields{
			"period":       &graphql.Field{Type: graphql.String},
			"totalRevenue": &graphql.Field{Type: graphql.Float},
			"orderCount":   &graphql.Field{Type: graphql.Int},
			"averageOrder": &graphql.Field{Type: graphql.Float},
			"growth":       &graphql.Field{Type: graphql.Float},
		},
	})

	userMetricsType := graphql.NewObject(graphql.ObjectConfig{
		Name: "UserMetrics",
		Fields: graphql.Fields{
			"period":        &graphql.Field{Type: graphql.String},
			"newUsers":      &graphql.Field{Type: graphql.Int},
			"activeUsers":   &graphql.Field{Type: graphql.Int},
			"retentionRate": &graphql.Field{Type: graphql.Float},
		},
	})

	// Define root query
	rootQuery := graphql.NewObject(graphql.ObjectConfig{
		Name: "Query",
		Fields: graphql.Fields{
			"overview": &graphql.Field{
				Type: analyticsOverviewType,
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					return h.analyticsService.GetOverview(context.Background())
				},
			},
			"eventLogs": &graphql.Field{
				Type: graphql.NewList(eventLogType),
				Args: graphql.FieldConfigArgument{
					"limit": &graphql.ArgumentConfig{Type: graphql.Int},
					"skip":  &graphql.ArgumentConfig{Type: graphql.Int},
				},
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					limit := 10
					skip := 0

					if l, ok := p.Args["limit"].(int); ok {
						limit = l
					}
					if s, ok := p.Args["skip"].(int); ok {
						skip = s
					}

					return h.analyticsService.GetRecentEventLogs(context.Background(), limit, skip)
				},
			},
			"userAnalytics": &graphql.Field{
				Type: userAnalyticsType,
				Args: graphql.FieldConfigArgument{
					"userId": &graphql.ArgumentConfig{Type: graphql.NewNonNull(graphql.String)},
				},
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					userId := p.Args["userId"].(string)
					return h.analyticsService.GetUserAnalytics(context.Background(), userId)
				},
			},
			"productAnalytics": &graphql.Field{
				Type: productAnalyticsType,
				Args: graphql.FieldConfigArgument{
					"productId": &graphql.ArgumentConfig{Type: graphql.NewNonNull(graphql.String)},
				},
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					productId := p.Args["productId"].(string)
					return h.analyticsService.GetProductAnalytics(context.Background(), productId)
				},
			},
			"orderAnalytics": &graphql.Field{
				Type: orderAnalyticsType,
				Args: graphql.FieldConfigArgument{
					"orderId": &graphql.ArgumentConfig{Type: graphql.NewNonNull(graphql.String)},
				},
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					orderId := p.Args["orderId"].(string)
					return h.analyticsService.GetOrderAnalytics(context.Background(), orderId)
				},
			},
			"revenueMetrics": &graphql.Field{
				Type: graphql.NewList(revenueMetricsType),
				Args: graphql.FieldConfigArgument{
					"period": &graphql.ArgumentConfig{Type: graphql.String},
					"days":   &graphql.ArgumentConfig{Type: graphql.Int},
				},
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					period := "daily"
					days := 30

					if pr, ok := p.Args["period"].(string); ok {
						period = pr
					}
					if d, ok := p.Args["days"].(int); ok {
						days = d
					}

					return h.analyticsService.GetRevenueMetrics(context.Background(), period, days)
				},
			},
			"userMetrics": &graphql.Field{
				Type: graphql.NewList(userMetricsType),
				Args: graphql.FieldConfigArgument{
					"period": &graphql.ArgumentConfig{Type: graphql.String},
					"days":   &graphql.ArgumentConfig{Type: graphql.Int},
				},
				Resolve: func(p graphql.ResolveParams) (interface{}, error) {
					period := "daily"
					days := 30

					if pr, ok := p.Args["period"].(string); ok {
						period = pr
					}
					if d, ok := p.Args["days"].(int); ok {
						days = d
					}

					return h.analyticsService.GetUserMetrics(context.Background(), period, days)
				},
			},
		},
	})

	// Create schema
	return graphql.NewSchema(graphql.SchemaConfig{
		Query: rootQuery,
	})
}

func (h *GraphQLHandler) HandleGraphQL(c *gin.Context) {
	var requestBody struct {
		Query     string                 `json:"query"`
		Variables map[string]interface{} `json:"variables"`
	}

	if err := c.ShouldBindJSON(&requestBody); err != nil {
		h.logger.WithError(err).Error("Failed to parse GraphQL request")
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request body"})
		return
	}

	result := graphql.Do(graphql.Params{
		Schema:         h.schema,
		RequestString:  requestBody.Query,
		VariableValues: requestBody.Variables,
		Context:        c.Request.Context(),
	})

	if len(result.Errors) > 0 {
		h.logger.WithField("errors", result.Errors).Error("GraphQL execution errors")
	}

	c.JSON(http.StatusOK, result)
}

func (h *GraphQLHandler) HandleGraphQLPlayground(c *gin.Context) {
	playground := `
<!DOCTYPE html>
<html>
<head>
    <meta charset=utf-8/>
    <meta name="viewport" content="user-scalable=no, initial-scale=1.0, minimum-scale=1.0, maximum-scale=1.0, minimal-ui">
    <title>GraphQL Playground</title>
    <link rel="stylesheet" href="//cdn.jsdelivr.net/npm/graphql-playground-react/build/static/css/index.css" />
    <link rel="shortcut icon" href="//cdn.jsdelivr.net/npm/graphql-playground-react/build/favicon.png" />
    <script src="//cdn.jsdelivr.net/npm/graphql-playground-react/build/static/js/middleware.js"></script>
</head>
<body>
    <div id="root">
        <style>
            body {
                background-color: rgb(23, 42, 58);
                font-family: Open Sans, sans-serif;
                height: 90vh;
            }
            #root {
                height: 100%;
                width: 100%;
                display: flex;
                align-items: center;
                justify-content: center;
            }
            .loading {
                font-size: 32px;
                font-weight: 200;
                color: rgba(255, 255, 255, .6);
                margin-left: 20px;
            }
            img {
                width: 78px;
                height: 78px;
            }
            .title {
                font-weight: 400;
            }
        </style>
        <img src="//cdn.jsdelivr.net/npm/graphql-playground-react/build/logo.png" alt="">
        <div class="loading"> Loading
            <span class="title">GraphQL Playground</span>
        </div>
    </div>
    <script>window.addEventListener('load', function (event) {
        GraphQLPlayground.init(document.getElementById('root'), {
            endpoint: '/graphql'
        })
    })</script>
</body>
</html>`

	c.Header("Content-Type", "text/html")
	c.String(http.StatusOK, playground)
}