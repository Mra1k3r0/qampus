# 02b Schema and ticket expiry

Parent: `02-architecture.md`. Scope: the entity diagram, the key constraints,
and the sweep that expires tickets after their Manila service day. The column
list is in `02-architecture.md` section 4.

## Entity diagram

```mermaid
erDiagram
  USERS ||--o{ TICKETS : owns
  USERS |o--o{ TICKETS : calls
  USERS |o--o{ AUDIT_LOG : acts
  SERVICES ||--o{ COUNTERS : has
  SERVICES ||--o{ TICKETS : queues
  COUNTERS |o--o{ TICKETS : serves
  USERS ||--o{ PUSH_SUBSCRIPTIONS : receives

  USERS {
    INTEGER id PK
    TEXT full_name
    TEXT student_no UK
    TEXT email UK
    TEXT password_hash
    TEXT role
    INTEGER is_active
    TEXT email_verified_at
    INTEGER session_version
    TEXT password_changed_at
    TEXT avatar_type
    TEXT avatar_value
    TEXT avatar_updated_at
    TEXT created_at
  }

  SERVICES {
    INTEGER id PK
    TEXT code UK
    TEXT name
    TEXT description
    INTEGER avg_minutes
    TEXT open_days
    TEXT opens_at
    TEXT closes_at
    INTEGER is_open
    TEXT created_at
  }

  COUNTERS {
    INTEGER id PK
    INTEGER service_id FK
    TEXT name
    INTEGER is_active
  }

  TICKETS {
    INTEGER id PK
    TEXT code
    INTEGER service_id FK
    INTEGER user_id FK
    INTEGER counter_id FK
    INTEGER called_by FK
    TEXT status
    TEXT note
    TEXT service_date
    INTEGER sequence
    INTEGER call_count
    TEXT called_at
    TEXT started_at
    TEXT ended_at
    TEXT created_at
    TEXT updated_at
  }

  AUDIT_LOG {
    INTEGER id PK
    INTEGER actor_user_id FK
    TEXT action
    TEXT entity_type
    INTEGER entity_id
    TEXT before_json
    TEXT after_json
    TEXT request_id
    TEXT created_at
  }

  SESSIONS {
    TEXT sid PK
    TEXT sess
    TEXT expires_at
  }

  PUSH_SUBSCRIPTIONS {
    INTEGER id PK
    INTEGER user_id FK
    TEXT endpoint UK
    TEXT p256dh
    TEXT auth
    TEXT user_agent
    TEXT created_at
    TEXT updated_at
  }

  SCHEMA_MIGRATIONS {
    TEXT version PK
    TEXT applied_at
  }
```

`tickets.counter_id` and `tickets.called_by` are nullable. `audit_log.actor_user_id` is null for system actions. A ticket is unique by `(service_id, service_date, sequence)` and by `(code, service_date)`. The partial unique index allows only one of `waiting`, `called`, or `serving` per student, service, and day. `push_subscriptions.endpoint` is unique across users, so signing in on the same browser moves the row to the new user; a 404 or 410 reply from the push service deletes the row.

`email_verified_at` is null until the address is proved, and `session_version` invalidates old sessions after a reset. The `auth_challenges`, `auth_throttle`, and `mail_outbox` tables are documented in `02c-auth-schema.md`.

## Ticket expiry

A ticket belongs to the Manila service day in `service_date`. When that day ends, an active ticket is stale. The sweep expires stale `waiting`, `called`, and `serving` tickets:

- once at startup after migrations and seeding,
- once on the first request of each new Manila day,
- and on demand with `node scripts/db.js expire` or `node scripts/db.js expire --dry-run`.

```mermaid
flowchart TD
  A[Process start] --> B[Open database and run migrations]
  B --> C{Services table empty}
  C -- yes --> D[Seed demo data]
  C -- no --> E[Run startup expiry sweep]
  D --> E
  E --> F[Create app and listen]
  F --> G[First request of a new Manila day]
  G --> H[Select tickets before today with status waiting, called, or serving]
  H --> I{Any stale tickets}
  I -- no --> J[Remember the swept date and continue]
  I -- yes --> K[BEGIN IMMEDIATE]
  K --> L[Set status to expired]
  L --> M[Set ended_at to the end of that ticket service day]
  M --> N[Set updated_at to the sweep time]
  N --> O[Write one ticket.expire audit row per ticket]
  O --> P[COMMIT]
  P --> J

  subgraph ReadGuard [Read guard]
    R[Read a ticket] --> S{Stale active ticket}
    S -- yes --> T[Return an expired view]
    S -- no --> U[Return the stored ticket]
  end
```

The read guard means the UI cannot show a prior-day ticket as usable even before the sweep writes the row. The next sweep persists it. Because sequence and uniqueness are scoped by `service_date`, today's first ticket starts at 1 again while history stays in the table.
