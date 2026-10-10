import swaggerUi from "swagger-ui-express";
import { Router } from "express";

const openApiSpec = {
  openapi: "3.0.0",
  info: {
    title: "MediCare 360 API",
    version: "1.0.0",
    description:
      "Production Hospital Management System API with strict RBAC, rotating refresh tokens, and audit logging.",
  },
  servers: [{ url: "/api/v1", description: "API Base v1" }],
  paths: {
    "/health": {
      get: {
        summary: "Liveness and system health probe",
        responses: { 200: { description: "Service is healthy" } },
      },
    },
    "/auth/register": {
      post: {
        summary: "Register new patient account",
        responses: { 201: { description: "User registered" } },
      },
    },
    "/auth/login": {
      post: {
        summary: "Authenticate user and issue rotating tokens",
        responses: { 200: { description: "Logged in successfully" } },
      },
    },
    "/auth/refresh": {
      post: {
        summary: "Rotate refresh token and issue fresh access token",
        responses: {
          200: { description: "Token rotated" },
          401: { description: "Reuse detected / Expired" },
        },
      },
    },
    "/auth/me": {
      get: {
        summary: "Get current authenticated user",
        security: [{ BearerAuth: [] }],
        responses: { 200: { description: "User profile" } },
      },
    },
  },
  components: {
    securitySchemes: {
      BearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
      },
    },
  },
};

export const swaggerRouter: Router = Router();
swaggerRouter.use("/docs", swaggerUi.serve, swaggerUi.setup(openApiSpec));
