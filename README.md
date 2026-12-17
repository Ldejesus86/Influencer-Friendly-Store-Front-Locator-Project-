# Social Experiment
## Influencer-Friendly Storefront Locator

CS 546 Web Development — Final Project, Group 9

## Team Members

- Brien Bledsoe
- Tamia Wellington
- Philip Samuel
- Liri Doron
- Luisblack Dejesus

## Project Overview

Social Experiment is a full-stack web application designed to help content creators discover influencer-friendly locations and connect with businesses.

## Application Features

- User registration, authentication, and role-based authorization
- Business account registration and administrator verification
- Location ownership claims and administrator approval
- Location submission and moderation
- Business location management
- Public location discovery
- Community ratings, reviews, comments, and likes
- Trending locations and score calculation

## Technology Stack

- Node.js
- Express
- MongoDB
- Handlebars
- HTML, CSS, and JavaScript
- express-session
- bcrypt
- dotenv

## Application Setup Instructions

### 1. Prerequisites

- Node.js and npm
- MongoDB Community Server

### 2. Extract the Project

Extract the submitted ZIP file into a local directory.

Open a terminal in the extracted project directory containing `package.json` and `app.js`.

### 3. Install Dependencies

```bash
npm install
```

### 4. Configure Environment Variables

Create a `.env` file in the project root using `.env.example` as a template.

```env
PORT=3000
MONGO_URI=mongodb://localhost:27017
MONGO_DB_NAME=influencerFriendlyStoreFrontLocator
SESSION_SECRET=replace_with_your_own_secret
```

Replace the session secret with your own securely generated value.

### 5. Start MongoDB

Ensure your local MongoDB service is running before executing the database seed script or starting the application.

### 6. Seed the Database

Execute the following command to populate the application database:

```bash
npm run seed
```

The primary database seed script is located at:

```text
tasks/seed.js
```

An additional trending data seed script is provided at:

```text
tasks/seedTrending.js
```

Use a dedicated project database to avoid affecting unrelated data.

### 7. Create an Administrator Account

To access administrator functionality, add the following variables to your `.env` file:

```env
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=AdminDemo123!
ADMIN_DISPLAY_NAME=Project Administrator
```

These are example credentials for local evaluation. They can be replaced with your own credentials.

Execute:

```bash
node tasks/createAdmin.js
```

Upon successful creation, the terminal will display an administrator account creation confirmation.

The administrator login page is available at:

```text
http://localhost:3000/admin/login
```

### 8. Start the Application

Execute:

```bash
npm start
```

Open the following URL in your browser:

```text
http://localhost:3000
```

### 9. Access Application Functionality

| Functionality | Route |
|---|---|
| Homepage | `/` |
| User Registration | `/register` |
| User Login | `/login` |
| User Profile | `/profile` |
| Location Discovery | `/locations` |
| Location Submission | `/locations/submit` |
| Business Dashboard | `/business/dashboard` |
| Administrator Login | `/admin/login` |
| Administrator Dashboard | `/admin/dashboard` |

Protected functionality requires authentication and the appropriate account permissions.

## Repository

https://github.com/Ldejesus86/Influencer-Friendly-Store-Front-Locator-Project-

## Project Status

Final project submission for CS 546 Web Development, Group 9.