package logger

import (
	"github.com/sirupsen/logrus"
)

// Logger wraps logrus.Logger
type Logger struct {
	*logrus.Logger
}

// New creates a new logger instance
func New() *Logger {
	log := logrus.New()
	log.SetFormatter(&logrus.JSONFormatter{})
	return &Logger{Logger: log}
}

// NewWithLevel creates a new logger with specified level
func NewWithLevel(level logrus.Level) *Logger {
	log := logrus.New()
	log.SetLevel(level)
	log.SetFormatter(&logrus.JSONFormatter{})
	return &Logger{Logger: log}
}