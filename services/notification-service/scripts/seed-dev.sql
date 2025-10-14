-- Development seed data for notification service
\c notification_db;

-- Insert sample templates
INSERT INTO templates (id, name, slug, description, channel, status, subject, content, variables, created_by, published_at) VALUES
(
    '550e8400-e29b-41d4-a716-446655440001',
    'Welcome Email',
    'welcome-email',
    'Welcome email template for new users',
    'email',
    'published',
    'Welcome to {{app_name}}!',
    '<h1>Welcome {{user_name}}!</h1><p>Thank you for joining {{app_name}}. We''re excited to have you on board!</p><p>Get started by exploring our features and don''t hesitate to reach out if you need help.</p>',
    '["user_name", "app_name"]',
    '550e8400-e29b-41d4-a716-446655440000',
    NOW()
),
(
    '550e8400-e29b-41d4-a716-446655440002',
    'Order Confirmation Email',
    'order-confirmation-email',
    'Email template for order confirmations',
    'email',
    'published',
    'Order Confirmation - {{order_number}}',
    '<h1>Order Confirmed!</h1><p>Hi {{user_name}},</p><p>Your order {{order_number}} has been confirmed and is being processed.</p><p><strong>Order Details:</strong></p><ul>{{#items}}<li>{{name}} - {{quantity}} x {{price}}</li>{{/items}}</ul><p><strong>Total: {{total}}</strong></p>',
    '["user_name", "order_number", "items", "total"]',
    '550e8400-e29b-41d4-a716-446655440000',
    NOW()
),
(
    '550e8400-e29b-41d4-a716-446655440003',
    'Password Reset Email',
    'password-reset-email',
    'Email template for password reset requests',
    'email',
    'published',
    'Reset Your Password',
    '<h1>Password Reset Request</h1><p>Hi {{user_name}},</p><p>You requested to reset your password. Click the link below to reset it:</p><p><a href="{{reset_link}}">Reset Password</a></p><p>This link will expire in {{expiry_hours}} hours.</p><p>If you didn''t request this, please ignore this email.</p>',
    '["user_name", "reset_link", "expiry_hours"]',
    '550e8400-e29b-41d4-a716-446655440000',
    NOW()
),
(
    '550e8400-e29b-41d4-a716-446655440004',
    'Order Shipped SMS',
    'order-shipped-sms',
    'SMS template for order shipment notifications',
    'sms',
    'published',
    NULL,
    'Hi {{user_name}}! Your order {{order_number}} has been shipped and will arrive by {{delivery_date}}. Track: {{tracking_url}}',
    '["user_name", "order_number", "delivery_date", "tracking_url"]',
    '550e8400-e29b-41d4-a716-446655440000',
    NOW()
),
(
    '550e8400-e29b-41d4-a716-446655440005',
    'Payment Successful Push',
    'payment-successful-push',
    'Push notification template for successful payments',
    'push',
    'published',
    'Payment Successful',
    'Your payment of {{amount}} for order {{order_number}} was processed successfully.',
    '["amount", "order_number"]',
    '550e8400-e29b-41d4-a716-446655440000',
    NOW()
),
(
    '550e8400-e29b-41d4-a716-446655440006',
    'Low Stock Alert',
    'low-stock-alert',
    'In-app notification for low stock alerts',
    'in_app',
    'published',
    'Low Stock Alert',
    'The product "{{product_name}}" is running low on stock. Only {{stock_count}} items remaining.',
    '["product_name", "stock_count"]',
    '550e8400-e29b-41d4-a716-446655440000',
    NOW()
);

-- Insert sample user preferences
INSERT INTO user_preferences (id, user_id, email, phone, timezone, language, email_verified, phone_verified, preferences) VALUES
(
    '660e8400-e29b-41d4-a716-446655440001',
    '770e8400-e29b-41d4-a716-446655440001',
    'john.doe@example.com',
    '+1234567890',
    'America/New_York',
    'en',
    true,
    true,
    '{
        "email_notifications": {
            "marketing": true,
            "order_updates": true,
            "security_alerts": true,
            "newsletter": false
        },
        "sms_notifications": {
            "order_updates": true,
            "security_alerts": true,
            "marketing": false
        },
        "push_notifications": {
            "order_updates": true,
            "marketing": false,
            "security_alerts": true
        },
        "in_app_notifications": {
            "all": true
        },
        "quiet_hours": {
            "enabled": true,
            "start": "22:00",
            "end": "08:00"
        }
    }'
),
(
    '660e8400-e29b-41d4-a716-446655440002',
    '770e8400-e29b-41d4-a716-446655440002',
    'jane.smith@example.com',
    '+1987654321',
    'Europe/London',
    'en',
    true,
    false,
    '{
        "email_notifications": {
            "marketing": false,
            "order_updates": true,
            "security_alerts": true,
            "newsletter": true
        },
        "sms_notifications": {
            "order_updates": false,
            "security_alerts": true,
            "marketing": false
        },
        "push_notifications": {
            "order_updates": true,
            "marketing": true,
            "security_alerts": true
        },
        "in_app_notifications": {
            "all": true
        },
        "quiet_hours": {
            "enabled": false
        }
    }'
);

-- Insert sample user devices
INSERT INTO user_devices (id, user_id, device_token, device_type, platform, app_version, is_active) VALUES
(
    '880e8400-e29b-41d4-a716-446655440001',
    '770e8400-e29b-41d4-a716-446655440001',
    'fcm_token_123456789abcdef',
    'mobile',
    'android',
    '1.2.3',
    true
),
(
    '880e8400-e29b-41d4-a716-446655440002',
    '770e8400-e29b-41d4-a716-446655440001',
    'apns_token_987654321fedcba',
    'mobile',
    'ios',
    '1.2.3',
    true
),
(
    '880e8400-e29b-41d4-a716-446655440003',
    '770e8400-e29b-41d4-a716-446655440002',
    'fcm_token_abcdef123456789',
    'mobile',
    'android',
    '1.2.2',
    true
);

-- Insert sample notifications
INSERT INTO notifications (id, user_id, template_id, channel, status, priority, subject, content, recipient_email, scheduled_at, sent_at, delivered_at) VALUES
(
    '990e8400-e29b-41d4-a716-446655440001',
    '770e8400-e29b-41d4-a716-446655440001',
    '550e8400-e29b-41d4-a716-446655440001',
    'email',
    'delivered',
    'normal',
    'Welcome to MyApp!',
    '<h1>Welcome John!</h1><p>Thank you for joining MyApp. We''re excited to have you on board!</p>',
    'john.doe@example.com',
    NOW() - INTERVAL '1 hour',
    NOW() - INTERVAL '55 minutes',
    NOW() - INTERVAL '50 minutes'
),
(
    '990e8400-e29b-41d4-a716-446655440002',
    '770e8400-e29b-41d4-a716-446655440002',
    '550e8400-e29b-41d4-a716-446655440001',
    'email',
    'sent',
    'normal',
    'Welcome to MyApp!',
    '<h1>Welcome Jane!</h1><p>Thank you for joining MyApp. We''re excited to have you on board!</p>',
    'jane.smith@example.com',
    NOW() - INTERVAL '30 minutes',
    NOW() - INTERVAL '25 minutes',
    NULL
),
(
    '990e8400-e29b-41d4-a716-446655440003',
    '770e8400-e29b-41d4-a716-446655440001',
    '550e8400-e29b-41d4-a716-446655440005',
    'push',
    'delivered',
    'high',
    'Payment Successful',
    'Your payment of $99.99 for order ORD-12345 was processed successfully.',
    NULL,
    NOW() - INTERVAL '2 hours',
    NOW() - INTERVAL '2 hours',
    NOW() - INTERVAL '2 hours'
);

-- Insert sample notification logs
INSERT INTO notification_logs (notification_id, event_type, event_data) VALUES
(
    '990e8400-e29b-41d4-a716-446655440001',
    'created',
    '{"template_id": "550e8400-e29b-41d4-a716-446655440001", "channel": "email"}'
),
(
    '990e8400-e29b-41d4-a716-446655440001',
    'sent',
    '{"provider": "smtp", "message_id": "msg_123456"}'
),
(
    '990e8400-e29b-41d4-a716-446655440001',
    'delivered',
    '{"provider": "smtp", "delivered_at": "2024-01-15T10:30:00Z"}'
);

-- Insert sample unsubscribe tokens
INSERT INTO unsubscribe_tokens (token, user_id, category, expires_at) VALUES
(
    'unsub_token_123456789abcdef',
    '770e8400-e29b-41d4-a716-446655440001',
    'marketing',
    NOW() + INTERVAL '30 days'
),
(
    'unsub_token_987654321fedcba',
    '770e8400-e29b-41d4-a716-446655440002',
    'newsletter',
    NOW() + INTERVAL '30 days'
);