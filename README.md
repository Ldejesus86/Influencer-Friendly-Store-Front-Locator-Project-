# Social Experiment
## Influencer-Friendly Storefront Locator

CS 546 Web Development — Final Project, Group 9

## Project Overview

Social Experiment is a web application designed to help content creators discover influencer-friendly locations and connect with businesses for potential collaborations.

## Technology Stack

- Node.js
- Express
- MongoDB
- Handlebars
- HTML, CSS, and JavaScript
- express-session
- bcrypt
- dotenv

## Local Development Setup

### 1. Prerequisites

- Node.js and npm
- MongoDB Community Server
- Git

### 2. Clone the Repository

```bash
git clone https://github.com/Ldejesus86/Influencer-Friendly-Store-Front-Locator-Project-.git
cd Influencer-Friendly-Store-Front-Locator-Project-
```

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

Do not commit your `.env` file to GitHub.

### 5. Start MongoDB

Ensure your local MongoDB service is running before using database-dependent features.

### 6. Start the Application

```bash
npm start
```

Open http://localhost:3000 in your browser.



## Development Guidelines

- Follow CS 546 course implementation patterns.
- Use ES modules and async/await.
- Perform appropriate input validation.
- Maintain consistent collection and variable naming.
- Do not commit credentials or node_modules.
- Coordinate shared application changes with team members.

## Project Status

The initial MongoDB and Express application infrastructure has been implemented and tested.

Individual application features are currently under development.