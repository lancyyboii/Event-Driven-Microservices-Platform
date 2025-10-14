import { gql } from 'apollo-server-express';

export const typeDefs = gql`
  extend schema
    @link(url: "https://specs.apollo.dev/federation/v2.0", import: ["@key", "@shareable", "@external", "@requires", "@provides"])

  type User @key(fields: "id") {
    id: ID!
    email: String!
    firstName: String!
    lastName: String!
    fullName: String!
    role: UserRole!
    isActive: Boolean!
    emailVerified: Boolean!
    profile: UserProfile
    createdAt: String!
    updatedAt: String!
    version: Int!
  }

  type UserProfile {
    id: ID!
    dateOfBirth: String
    phoneNumber: String
    avatar: String
    bio: String
    address: String
    city: String
    state: String
    zipCode: String
    country: String
    language: String!
    timezone: String!
    currency: String!
    emailNotifications: Boolean!
    smsNotifications: Boolean!
    marketingEmails: Boolean!
    createdAt: String!
    updatedAt: String!
  }

  type UserSession {
    id: ID!
    sessionToken: String!
    ipAddress: String
    userAgent: String
    deviceInfo: String
    location: String
    isActive: Boolean!
    expiresAt: String!
    lastActivity: String!
    createdAt: String!
  }

  type UserAuditLog {
    id: ID!
    action: String!
    details: JSON
    ipAddress: String
    userAgent: String
    correlationId: String
    traceId: String
    createdAt: String!
  }

  enum UserRole {
    ADMIN
    USER
    MODERATOR
  }

  # Authentication types
  type AuthPayload {
    user: User!
    accessToken: String!
    refreshToken: String!
    expiresIn: Int!
  }

  type RefreshTokenPayload {
    accessToken: String!
    refreshToken: String!
    expiresIn: Int!
  }

  # Input types
  input RegisterInput {
    email: String!
    password: String!
    firstName: String!
    lastName: String!
  }

  input LoginInput {
    email: String!
    password: String!
  }

  input UpdateUserInput {
    firstName: String
    lastName: String
    role: UserRole
    isActive: Boolean
  }

  input UpdateProfileInput {
    dateOfBirth: String
    phoneNumber: String
    avatar: String
    bio: String
    address: String
    city: String
    state: String
    zipCode: String
    country: String
    language: String
    timezone: String
    currency: String
    emailNotifications: Boolean
    smsNotifications: Boolean
    marketingEmails: Boolean
  }

  input ChangePasswordInput {
    currentPassword: String!
    newPassword: String!
  }

  input ForgotPasswordInput {
    email: String!
  }

  input ResetPasswordInput {
    token: String!
    newPassword: String!
  }

  input UsersFilterInput {
    role: UserRole
    isActive: Boolean
    search: String
    createdAfter: String
    createdBefore: String
  }

  input PaginationInput {
    page: Int = 1
    limit: Int = 10
    sortBy: String = "createdAt"
    sortOrder: SortOrder = DESC
  }

  enum SortOrder {
    ASC
    DESC
  }

  type PaginatedUsers {
    users: [User!]!
    totalCount: Int!
    totalPages: Int!
    currentPage: Int!
    hasNextPage: Boolean!
    hasPreviousPage: Boolean!
  }

  # Custom scalar for JSON
  scalar JSON

  type Query {
    # User queries
    me: User
    user(id: ID!): User
    users(filter: UsersFilterInput, pagination: PaginationInput): PaginatedUsers!
    
    # Session queries
    mySessions: [UserSession!]!
    
    # Audit log queries
    myAuditLogs(limit: Int = 50): [UserAuditLog!]!
    userAuditLogs(userId: ID!, limit: Int = 50): [UserAuditLog!]!
  }

  type Mutation {
    # Authentication mutations
    register(input: RegisterInput!): AuthPayload!
    login(input: LoginInput!): AuthPayload!
    logout: Boolean!
    refreshToken(refreshToken: String!): RefreshTokenPayload!
    
    # User management mutations
    updateUser(id: ID!, input: UpdateUserInput!): User!
    updateProfile(input: UpdateProfileInput!): UserProfile!
    changePassword(input: ChangePasswordInput!): Boolean!
    
    # Password reset mutations
    forgotPassword(input: ForgotPasswordInput!): Boolean!
    resetPassword(input: ResetPasswordInput!): Boolean!
    
    # Email verification
    sendVerificationEmail: Boolean!
    verifyEmail(token: String!): Boolean!
    
    # Session management
    terminateSession(sessionId: ID!): Boolean!
    terminateAllSessions: Boolean!
    
    # Admin mutations
    activateUser(id: ID!): User!
    deactivateUser(id: ID!): User!
    deleteUser(id: ID!): Boolean!
  }

  type Subscription {
    userUpdated(userId: ID!): User!
    userSessionUpdated(userId: ID!): UserSession!
  }
`;

export default typeDefs;