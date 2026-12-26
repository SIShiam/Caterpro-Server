# CaterPro — Server

Express.js + MongoDB REST API for the CaterPro catering service management platform.

## Key Features
- **JWT Verification & RBAC**: Verifies BetterAuth JWKS tokens (`jose`) and enforces `customer`, `manager`, and `admin` role permissions.
- **Packages & Bookings**: Server-side search, filtering, sorting, pagination, and tamper-proof total calculation (`price * guests`).
- **Stripe Payments**: Pay-after-completion checkout session creation and server-side payment verification with duplicate-payment protection.
- **MongoDB Aggregation Analytics**: Backend aggregation pipelines for booking status distribution, monthly revenue, and popular packages.
- **CaterPro AI Assistant**: `/api/ai/chat` endpoint grounded in live database packages (supports Gemini API with `GEMINI_API_KEY` and smart catalog fallback).

## npm Packages
- `express`, `cors`, `dotenv`, `mongodb`, `jose`, `stripe`
