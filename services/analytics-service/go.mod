module github.com/platform/analytics-service

go 1.24

require (
	github.com/gin-gonic/gin v1.9.1
	github.com/gin-contrib/cors v1.5.0
	github.com/danielkov/gin-helmet/ginhelmet v1.0.2
	github.com/gin-contrib/gzip v0.0.6
	go.mongodb.org/mongo-driver v1.13.1
	github.com/99designs/gqlgen v0.17.42
	github.com/vektah/gqlparser/v2 v2.5.10
	github.com/platform/shared-events v0.0.0
	github.com/segmentio/kafka-go v0.4.47
	github.com/linkedin/goavro/v2 v2.12.0
	github.com/sirupsen/logrus v1.9.3
	github.com/opentracing/opentracing-go v1.2.0
	github.com/uber/jaeger-client-go v2.30.0+incompatible
	github.com/prometheus/client_golang v1.17.0
	github.com/google/uuid v1.5.0
	github.com/joho/godotenv v1.4.0
	github.com/gorilla/websocket v1.5.1
)

replace github.com/platform/shared-events => ../../shared/events