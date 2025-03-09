# Budget App Frontend

A vanilla JavaScript frontend for the Budget App, a personal finance management application.

## Features

- User authentication (login/register)
- Home page with application features
- Responsive design
- API integration with the backend

## Structure

- `index.html` - Main HTML file
- `css/styles.css` - CSS styles
- `js/api.js` - API service for backend communication
- `js/app.js` - Main application logic
- `openapi.json` - OpenAPI specification for the backend API

## Getting Started

1. Make sure the backend server is running
2. Open `index.html` in a web browser or serve the frontend directory with a web server

## API Integration

The frontend communicates with the backend API as defined in the OpenAPI specification. The `api.js` file contains methods for:

- User authentication (login/register)
- User profile management
- Data retrieval for various resources (currencies, accounts, etc.)

## Pages

- **Home**: Landing page with application features
- **Login**: User login form
- **Register**: New user registration form

## Authentication

The application uses JWT (JSON Web Token) for authentication. The token is stored in localStorage and included in API requests.

## Navigation

The application uses a simple hash-based routing system to navigate between pages without page reloads.

## Styling

The application uses a clean, responsive design with CSS variables for consistent theming.

## Future Enhancements

- Dashboard page with financial overview
- Transaction management (expenses, incomes, transfers)
- Account management
- Data visualization with charts
- Settings page for user preferences 