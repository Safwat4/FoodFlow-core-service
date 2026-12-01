# FoodFlow Core Service

FoodFlow Core Service manages the relatively stable identity and master data of a food-delivery platform: customer accounts and addresses, authentication, restaurant records, and the restaurant product catalog. It is the platform's **core domain service**, not an order-processing or delivery application.

> **Scope boundary:** This repository does not own order management, checkout, payment processing, delivery tracking, or other high-throughput operational workflows. Those capabilities belong in independent services.

## Table of Contents

- [Project Overview](#project-overview)
- [Core Features](#core-features)
- [Domain Design](#domain-design)
- [System Architecture](#system-architecture)
- [Technologies Used](#technologies-used)
- [Prerequisites](#prerequisites)
- [Installation](#installation)
- [Environment Variables](#environment-variables)
- [Running the Application](#running-the-application)
- [API Usage](#api-usage)
- [Project Structure](#project-structure)
- [Testing](#testing)
- [Screenshots and Demo](#screenshots-and-demo)
- [Future Roadmap](#future-roadmap)
- [Contributing](#contributing)
- [License](#license)

## Project Overview

FoodFlow Core Service provides a central, consistent source for customer identity and restaurant master data. It supports the foundational work needed by a food-delivery platform: creating and authenticating accounts, maintaining customer addresses, managing restaurants and their staff access, and maintaining products and branch-specific product details.

In a growing delivery platform, customer and restaurant records are read and changed for many reasons, while orders, payments, and delivery updates are frequent operational events. Keeping these responsibilities in separate domains helps avoid coupling account and catalog changes to transaction-processing workflows.

This separation is intended to:

- **Reduce contention and blast radius:** high-volume order activity does not need to share the same service boundary as customer profiles or restaurant administration.
- **Keep ownership clear:** the core service owns master records; operational services own their transactions and lifecycle.
- **Enable independent scaling and evolution:** services can be deployed, optimized, and scaled according to their own workload.
- **Support future decomposition:** explicit domain boundaries make it easier to evolve independent services without first untangling a shared application.
- **Protect data consistency:** consumers can reference stable customer, restaurant, branch, and product identifiers without owning those records.

The ERD describes the target domain model. The current repository includes working foundations for users, password resets, customer addresses, and restaurants. Branch access, permission mappings, and product catalog tables are part of the described domain but are not yet represented by migrations in this repository.

## Core Features

- **Identity and authentication:** customer and platform account registration, login, JWT-based access and refresh flows, and password hashing.
- **Password reset:** password-reset records with an expiring, consumable verification code.
- **Customer profiles:** authenticated users can retrieve and update their own profile.
- **Customer addresses:** authenticated customers can create, list, update, and delete their saved addresses, including geographic coordinates and a default-address indicator.
- **Restaurant administration:** restaurant records include ownership, status, and primary country; the codebase contains operations for listing, retrieving, creating, updating, and changing restaurant status.
- **Restaurant staff and branch access (domain target):** model restaurant members and explicitly associate their access with one or more branches.
- **Product catalog (domain target):** model restaurant products separately from branch-specific availability, price, and stock.
- **Role and permission vocabulary (domain target):** represent permissions and role-to-permission assignments for controlled access.
- **Database migrations and health check:** PostgreSQL schema changes are managed with Knex migrations, and the health endpoint checks database connectivity.

> **Implementation status:** endpoint modules and ERD concepts are not necessarily all wired into the running application. In particular, the restaurant router is not currently mounted in the main route table, and product, branch-access, and permission entities do not yet have migrations here. See [API Usage](#api-usage) for the routes currently registered by the application.

## Domain Design

The ERD groups the model into identity, customer, restaurant-access, and catalog data. The relationships below describe the intended domain; exact column names and constraints should be taken from the migrations as those entities are implemented.

| Entity | Responsibility | Key relationships |
|---|---|---|
| `users` | Shared identity record for platform users, such as customers, restaurant users, and administrators. Holds account/contact details, a password hash, and a system-level role. | A user can own multiple `customer_addresses`, have `password_resets`, own or participate in restaurants, and be represented by restaurant-member records. |
| `customer_addresses` | A customer's saved delivery/location address, including label, address fields, type, coordinates, and default status. | Each address belongs to one `users` record. A user can have multiple addresses. |
| `password_resets` | A time-bounded password-reset challenge. The verification value should be stored as a hash; expiry and consumption timestamps support one-time use. | Each reset record belongs to one `users` record. A user may have multiple reset attempts over time. |
| `restaurants` | Restaurant-level master record, including ownership, identity, lifecycle status, and primary country. | A restaurant is associated with an owning user and can have multiple branches, members, and products. |
| `restaurant_branches` | A physical or operational location belonging to a restaurant. Branch records are the scope for local access and product operations. | Each branch belongs to one `restaurants` record and can have staff access and product-detail records. |
| `restaurant_members` | Associates a user with a restaurant and describes their restaurant-level membership or role. This separates platform identity from restaurant-specific responsibilities. | Connects a `users` record to a `restaurants` record; membership can be scoped to branches through `member_branch_access`. |
| `member_branch_access` | Join entity that grants or records a member's access to a particular branch. It allows branch-level access rather than treating all restaurant staff as having universal access. | Connects a `restaurant_members` record to a `restaurant_branches` record. |
| `products` | Restaurant-owned catalog definition for a sellable item, such as its name and descriptive/catalog attributes. It represents the product independently of a branch's local operational values. | Belongs to a restaurant; can have branch-specific records in `product_branch_details`. |
| `product_branch_details` | Branch-specific product state, including whether the product is offered at that branch, its local price, and stock information. | Joins a `products` record with a `restaurant_branches` record. The pair should be constrained to avoid duplicate branch details for the same product. |
| `permissions` | Catalog of named capabilities that can be granted to a role, such as managing a catalog or updating a branch. | Connects to roles through `role_permissions`. |
| `role_permissions` | Join entity mapping a role to the permissions granted to that role. | Each mapping references a role and a `permissions` record; it supports many-to-many role/permission assignments. |

### Relationship summary

- A **user** owns customer addresses and is the identity referenced by account-related records.
- A **restaurant** has one owner and may contain multiple branches, products, and staff memberships.
- A **restaurant member** is a user acting within a restaurant context; `member_branch_access` narrows that membership to specific branches.
- A **product** describes the restaurant's catalog item. `product_branch_details` carries values that vary by location, such as availability, price, and stock.
- **Permissions** are reusable capabilities; `role_permissions` assigns those capabilities to roles rather than duplicating permission definitions for every account.

This model keeps global identity, restaurant ownership, staff membership, and branch-specific operational state distinct. It also lets a future order service refer to stable catalog and location identifiers without taking ownership of this master data.

## System Architecture

The service is organized around a core-data boundary. HTTP requests enter through the API layer, are validated, and are handled by domain/application logic that uses PostgreSQL-backed repositories. The current implementation uses Express routers, service/repository modules, and Knex for database access and migrations.

### Identity and Access Management

`users` is the shared identity anchor. Authentication verifies credentials and issues signed access/refresh tokens; passwords are stored as hashes rather than plaintext. Password reset is a separate, time-limited flow represented by `password_resets`.

Access has two distinct concerns:

1. **System identity/role** determines a user's broad platform-level category.
2. **Restaurant membership and branch access** determines what that user may do within a particular restaurant and location.

The ERD's `permissions` and `role_permissions` provide a place to define reusable capabilities. Fine-grained authorization should be enforced by application logic using the effective user, membership, role, and branch context—not inferred from an identifier supplied by a client.

### Customer Data Management

The customer profile is stored in `users`; customer-specific saved locations live in `customer_addresses`. A customer can manage multiple addresses, each with address details and coordinates. Separating address records from identity avoids a single-address limitation and makes ownership checks explicit.

### Restaurant Management

`restaurants` stores restaurant-level identity, ownership, and lifecycle status. Physical locations are modeled independently in `restaurant_branches`, so a restaurant can operate multiple branches without duplicating its organization-level information.

Staff are represented through `restaurant_members` rather than by treating a system role as sufficient proof of restaurant access. `member_branch_access` then scopes access to the relevant branch or branches.

### Product Catalog Management

`products` describes a restaurant's catalog items. It is master/catalog data, not an order line or a transaction record. Order services may refer to a product identifier and retain their own order-time snapshot of the information they need.

### Branch-Level Product Control

`product_branch_details` captures details that can differ by branch: availability, price, and stock. This avoids forcing one global price or availability value onto all locations and makes branch-level catalog operations explicit.

Stock in this domain is catalog/inventory state only. It is not a reservation, checkout, or order-fulfillment workflow; those concerns remain outside this service.

## Technologies Used

Versions are intentionally left as placeholders where they are not established as project support requirements. Update this table when versions are selected and verified for deployment.

| Technology | Version |
|------------|----------|
| Language: TypeScript | XX |
| Runtime: Node.js | XX |
| Framework: Express | XX |
| Database: PostgreSQL | XX |
| Database access / migrations: Knex (query builder) | XX |
| Authentication: JWT and bcrypt | XX |
| Cache: Not currently configured | TBD |
| Containerization: Not currently configured | TBD |
| Testing framework: Not currently configured | TBD |

## Prerequisites

Before running the service, install or provide:

- **Node.js and npm** compatible with the project's TypeScript/tooling dependencies. The supported runtime version is not yet documented; confirm it with the maintainers before production deployment.
- **PostgreSQL** and a database created for this service.
- **Git** to clone the repository.
- A local `.env` file containing the required database and authentication configuration described below.

The application connects directly to PostgreSQL. A cache, container configuration, and test runner are not currently defined in the repository.

## Installation

1. Clone the repository and enter its directory:

   ```bash
   git clone <REPOSITORY_URL>
   cd <REPOSITORY_DIRECTORY>
   ```

2. Install dependencies:

   ```bash
   npm install
   ```

3. Create a PostgreSQL database for the service:

   ```sql
   CREATE DATABASE <FOODFLOW_DATABASE>;
   ```

4. Create a `.env` file in the repository root and provide the values listed in [Environment Variables](#environment-variables). Do not commit this file or put real credentials in documentation.

5. Apply the database migrations:

   ```bash
   npm run migrate
   ```

6. Build the TypeScript application:

   ```bash
   npm run build
   ```

### Seed a system administrator

System administrators cannot be created through the public registration endpoint. To create or refresh a local testing admin, set these values in the repository-root `.env`:

```env
SYSTEM_ADMIN_EMAIL=
SYSTEM_ADMIN_PHONE=
SYSTEM_ADMIN_NAME=
SYSTEM_ADMIN_PASSWORD=
```

Then run:

```bash
npm run seed:system-admin
```

The seed stores a bcrypt password hash and can be rerun for the same email to update the account. Use the configured email and password with `POST /api/auth/login` to get an access token. Keep these credentials private and do not use test credentials in production.

## Environment Variables

The application loads `.env` from the repository root. Required values have no safe application default and must be configured. Variables with defaults can be omitted for local development.

| Variable | Description | Required / default |
|-----------|-------------|--------------------|
| `PORT` | HTTP port used by the application. | Optional; defaults to `3000`. |
| `DB_HOST` | PostgreSQL server host. | Optional; defaults to `localhost`. |
| `DB_PORT` | PostgreSQL server port. | Optional; defaults to `5432`. |
| `DB_USER` | PostgreSQL username. | Optional; defaults to `postgres`. |
| `DB_PASSWORD` | PostgreSQL password. | Required. |
| `DB_NAME` | Name of the PostgreSQL database. | Required. |
| `DB_POOL_MAX` | Maximum database connections in the Knex pool. | Optional; defaults to `10`. |
| `DB_MIGRATIONS_DIR` | Migration directory, relative to the repository root unless configured otherwise. | Optional; defaults to `./src/migrations`. |
| `DB_MIGRATIONS_EXTENSION` | Migration file extension. | Optional; defaults to `ts`. |
| `ACCESS_SECRET` | Secret used to sign access tokens. Use a securely generated value outside source control. | Required. |
| `SYSTEM_ADMIN_EMAIL` | Email for the system-admin seed account. | Required only when running `npm run seed:system-admin`. |
| `SYSTEM_ADMIN_PHONE` | Phone for the system-admin seed account. | Required only when running `npm run seed:system-admin`. |
| `SYSTEM_ADMIN_NAME` | Name for the system-admin seed account. | Required only when running `npm run seed:system-admin`. |
| `SYSTEM_ADMIN_PASSWORD` | Password for the system-admin seed account. | Required only when running `npm run seed:system-admin`. |
| `REFRESH_SECRET` | Secret used to sign refresh tokens. Use a securely generated value outside source control. | Required. |
| `ACCESS_EXPIRES_IN` | Access-token lifetime in the format expected by the token library. | Required. |
| `REFRESH_EXPIRES_IN` | Refresh-token lifetime in the format expected by the token library. | Required. |
| `NODE_ENV` | Runtime environment; production mode enables production cookie behavior. | Optional; unset means non-production behavior. |

Do not use production credentials or reusable secrets in local examples, screenshots, issue reports, or commits. Configure distinct access and refresh secrets and manage production values through the deployment platform's secret store.

## Running the Application

For local development, start the TypeScript watch process:

```bash
npm run dev
```

For a compiled run:

```bash
npm run build
npm start
```

The API is mounted under `/api`. With the default port, the database health check is available at `http://localhost:3000/api/health`. Startup requires valid database and token configuration.

## API Usage

The API accepts JSON request bodies for applicable endpoints. Authentication routes issue HTTP-only authentication cookies; protected endpoints require a valid authenticated session/token according to the configured authentication middleware.

### Routes currently registered by the application

| Method | Path | Purpose |
|--------|------|---------|
| `GET` | `/api/health` | Check application/database connectivity. |
| `POST` | `/api/auth/register` | Register a user. |
| `POST` | `/api/auth/login` | Authenticate a user. |
| `POST` | `/api/auth/forget-password` | Start the password-reset flow. |
| `POST` | `/api/auth/reset-password` | Complete a password reset. |
| `POST` | `/api/auth/refresh` | Refresh the access token using the refresh cookie. |
| `GET` | `/api/user/me` | Retrieve the authenticated user's profile. |
| `PATCH` | `/api/user/me` | Update the authenticated user's profile. |
| `GET` | `/api/customer/addresses` | List the authenticated user's addresses. |
| `POST` | `/api/customer/addresses` | Create an address for the authenticated user. |
| `PATCH` | `/api/customer/addresses/:addressId` | Update an address owned by the authenticated user. |
| `DELETE` | `/api/customer/addresses/:addressId` | Delete an address owned by the authenticated user. |

Example health check:

```bash
curl http://localhost:3000/api/health
```

Example protected address request (the exact body schema is defined by the endpoint DTO):

```bash
curl --request GET \
  --cookie "access_token=<ACCESS_TOKEN>" \
  http://localhost:3000/api/customer/addresses
```

### Planned API surface

The following paths illustrate likely endpoints for the ERD's restaurant, branch, staff, and catalog domains. They are **examples, not a claim that these routes are currently available**. Confirm and document the final route and payload contracts as those features are implemented.

```text
GET    /api/restaurants
POST   /api/restaurants
GET    /api/restaurants/{restaurantId}/branches
POST   /api/restaurants/{restaurantId}/branches
GET    /api/branches/{branchId}/products
PATCH  /api/branches/{branchId}/products/{productId}
```

The repository currently contains a restaurant router module, but it is not mounted in the main route table. Branch, member access, permission, and product routes are not yet part of the registered API.

## Project Structure

The current implementation uses feature-oriented `app` modules alongside shared infrastructure. As the domain grows, the following clean/layered structure is a recommended target; it is illustrative and does not imply that every listed module exists today.

```text
src/
├── app.ts
├── server.ts
├── routes.ts
├── modules/
│   ├── identity/
│   │   ├── domain/
│   │   ├── application/
│   │   ├── infrastructure/
│   │   └── presentation/
│   ├── customers/
│   │   ├── domain/
│   │   ├── application/
│   │   ├── infrastructure/
│   │   └── presentation/
│   ├── restaurants/
│   │   ├── domain/
│   │   ├── application/
│   │   ├── infrastructure/
│   │   └── presentation/
│   └── catalog/
│       ├── domain/
│       ├── application/
│       ├── infrastructure/
│       └── presentation/
├── common/
│   ├── config/
│   ├── database/
│   ├── http/
│   ├── logging/
│   └── validation/
└── migrations/
```

- **Domain** contains business concepts, invariants, and domain-level interfaces.
- **Application** coordinates use cases and transaction boundaries.
- **Infrastructure** implements persistence, token, and external-system adapters.
- **Presentation** handles HTTP routes, controllers, request validation, and response mapping.

Keep cross-module dependencies pointed toward domain/application contracts. Avoid coupling the customer and catalog modules directly to future order or payment implementations.

## Testing

There is currently no test script or testing framework configured in `package.json`. Once a test runner is selected, add it as a project script and run the corresponding commands, for example:

```bash
npm test
npm run test:integration
```

These are **placeholders** and will not work until the scripts and test framework are added. Tests should cover authentication and authorization boundaries, ownership checks for customer addresses, restaurant membership/branch access, and branch-specific product constraints as those features become available.

<!-- ## Screenshots and Demo

- **ERD diagram:** Not included in the repository yet. Add the approved diagram under `docs/architecture/` and link it here.
- **Screenshots:** Not available yet. Add sanitized screenshots or API documentation examples here when published.
- **Demo URL:** Not available yet. Add a public, non-production demo URL here if one is deployed. -->

## Future Roadmap

The core domain is designed to provide stable identity and catalog references to independently owned platform capabilities. Potential future services include:

- **Order Management Service** — order lifecycle and order-time item snapshots.
- **Cart Service** — temporary customer selections before checkout.
- **Payment Service** — payment authorization, capture, and refunds.
- **Delivery Service** — dispatch, assignment, and delivery tracking.
- **Notification Service** — customer and restaurant communications.
- **Review & Rating Service** — post-transaction feedback and ratings.

These are separate service boundaries, not features of this repository. Integration can be introduced through versioned APIs or asynchronous events when the platform requires it.

## Contributing

Contributions are welcome. Before opening a pull request:

1. Check existing issues and discuss substantial changes before implementation.
2. Keep changes within the core-domain boundary and avoid adding order, payment, checkout, or delivery workflows here.
3. Include or update migrations and relevant tests when changing persistence or behavior.
4. Run the available checks:

   ```bash
   npm run build
   ```

5. Document new environment variables, API contracts, and architectural decisions. Never commit secrets or real customer data.

## License

No license file is currently provided. Add a `LICENSE` file and replace this note with the selected license before redistributing this project.
