# Playtest Feedback Hub

## Project Description

Playtest Feedback Hub is a mobile web application designed to help game developers, game designers, and software developers collect and organize feedback during playtesting.

Feedback often arrives through multiple channels, such as Discord messages, screenshots, and verbal comments. Manually organizing this information can be time-consuming and makes it difficult to track recurring issues and prioritize improvements.

Playtest Feedback Hub aims to provide a centralized platform where playtesters can submit feedback and developers can easily review, categorize, and manage it.

## Product Vision Statement

For game developers, game designers, and software developers who need to collect feedback while testing their products, Playtest Feedback Hub is a mobile-friendly feedback management platform that centralizes and organizes playtest feedback in one place. Unlike manually collecting feedback from scattered messages, screenshots, and conversations, our product aims to make feedback easier to access, understand, and act upon.

## Core Team

The following people are responsible for designing and developing Playtest Feedback Hub.

- [Leo Chen](https://github.com/Lappass)
- [Uwa Igbinedion](https://github.com/uwa00)
- [Anthony Kim](https://github.com/CrystalCM4)
- [Guyu Sun](https://github.com/GoodrainCN)
- [Ben Zaslavsky](https://github.com/benzaslavsky)

## Project History

Playtest Feedback Hub originated from the challenges developers face when collecting feedback during game development. Feedback can become scattered across communication platforms, screenshots, and verbal conversations, making it difficult to organize and use effectively.

Our team developed the idea of creating a centralized, mobile-friendly application that streamlines feedback collection and management. The project is being developed as part of a collaborative software engineering project.

## Key Features

Planned features include:

- a mobile-friendly interface for submitting feedback.
- centralized storage for playtest feedback.
- feedback categorization, such as bugs, gameplay, art, and audio.
- support for screenshots or other relevant attachments, if implemented.
- tools for developers to review and organize submissions.

Features are subject to change as development progresses.

## Deployment

[Open Playtest Feedback Hub](https://playtest.162-243-76-87.sslip.io/) · [Check API status](https://playtest.162-243-76-87.sslip.io/api/health)

The course demo runs on a single DigitalOcean Droplet. This temporary hostname follows the Droplet’s public IPv4 address. Update these links if the server is replaced.

The [Droplet guide](deploy/README.md) covers HTTPS, Docker Compose and persistent uploads. The [automatic release guide](deploy/automatic-releases.md) covers deployment after a successful CI run and rollback.

## Getting Started

The Sprint 1 front end uses React, React Router, and Vite. Install Node.js 22.12 or newer (Node.js 24 is recommended), then run:

```sh
cd front-end
npm install
npm run dev
```

Open the local URL printed by Vite, normally http://localhost:5173.

The front end gets its data from the Express.js back end, so start it too. In a second terminal, run:

```sh
cd back-end
npm install
npm run dev
```

The server runs at http://localhost:3000. Check it with http://localhost:3000/api/health. Vite forwards every `/api` and `/uploads` request from the front end to this server.

For the database, copy `back-end/.env.example` to `back-end/.env` and put our MongoDB Atlas connection string in `MONGODB_URI` (it's in the group chat). Also add a `JWT_SECRET` (any long random string), it's used to sign the login cookie. Don't commit `.env`.

Images that playtesters attach to feedback are saved in `back-end/uploads/` and served at `/uploads/<file name>`. PNG, JPEG, GIF and WebP files up to 5 MB are accepted, with at most 5 images per feedback. The folder is ignored by git.

## Building and Testing

From `front-end`, run `npm run build` to verify a production build. Run `npm run preview` to preview that build locally.

From `back-end`, run `npm test` to run the mocha and chai unit tests. Run `npm run coverage` to see code coverage with c8.
To run a single test file, run `npx mocha test/feedback.test.js` (or any other file in `back-end/test`).
Tests use a temporary in-memory MongoDB (mongodb-memory-server), so they don't need the `.env` file.

## Contributing

We welcome contributions from team members and other authorized contributors.

Before contributing, please read our [Contributing Guidelines](./CONTRIBUTING.md) for information about team norms, Git workflow, development setup, and Pull Request procedures.

## Additional Documentation

- [Contributing Guidelines](./CONTRIBUTING.md) — Rules and procedures for contributing to the project.

Additional documentation will be linked here as it becomes available.

## Accounts (Sprint 2)

Open `/signup` and enter an email and matching passwords (8–128 characters).
The form posts JSON to `POST /api/auth/register`, shows validation or duplicate-email
errors, and displays a sign-in link after a successful registration.

The endpoint returns `{user: {id, email}}` with status 201. Email addresses are
trimmed and normalized to lowercase; duplicate registrations return 409, invalid
credentials return 400, and non-JSON requests return 415. Passwords use salted
scrypt hashes. After registration, clients can sign in with the same credentials.

Send JSON `{email, password}` to `POST /api/auth/login` to start a 24-hour
session. The response returns `{user: {id, email}}` and sets an HttpOnly,
SameSite=Strict cookie. In production mode, the cookie requires HTTPS.
`GET /api/auth/me` returns the current account or 401 when the session is missing
or expired.

After signing in, create a project from My Projects. Each account sees its own
projects and can review the feedback those projects receive. Public projects appear
in Explore. Private projects are accessible through their direct playtest link or QR code.
Feedback submitted while signed in appears in that account's Feedback History,
including anonymous submissions. Guests can still submit through a playtest link,
and the project owner receives their feedback.

Accounts, projects and feedback are stored in MongoDB Atlas. Login cookies remain
valid across restarts when the JWT signing secret stays the same. Uploaded images
use a separate persistent volume on the Droplet.

Run `npm test` in `back-end` for the account and existing API tests, and
`npm run build` in `front-end` to check the UI build. To review manually, register a
new email, verify the success message, then repeat with the same email and confirm
the duplicate-account error. Also check mismatched passwords.

### Password recovery in development

The original demo displays a reset link without verifying the email address. Public builds hide that flow and the API rejects both demo endpoints by default. Signed-in users can still change their password under Account.

To exercise the demo locally with an isolated test database, run `NODE_ENV=development npm run dev` in `back-end` and `VITE_DEMO_RECOVERY=true npm run dev` in `front-end`. Never enable demo recovery against shared or production data. A public recovery flow requires delivery to the account owner's verified address.
