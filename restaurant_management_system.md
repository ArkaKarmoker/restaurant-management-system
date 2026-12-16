# Restaurant Management System

---

## 1. Project Overview

Your task is to develop a web-based **Restaurant Management System** that helps restaurant owners and staff manage daily restaurant operations.

The system should allow restaurant administrators to manage food categories, menu items, customer orders, tables, and billing.

Customers should be able to browse the restaurant's food menu, select food items, place orders, and view their order status.

The main objective of this assignment is to demonstrate your ability to develop a complete full-stack web application using the technologies you have learned throughout the course.

## 2. Project Objectives

By completing this project, you should demonstrate your ability to:

- Apply Python and Object-Oriented Programming (OOP) concepts.
- Develop backend applications using Django.
- Build REST APIs using Django REST Framework.
- Develop frontend interfaces using React.js.
- Design and manage relational databases.
- Implement user authentication and authorization.
- Perform CRUD operations.
- Integrate React with Django REST APIs.
- Implement basic business logic in a real-world application.

## 3. User Roles

The application should have the following user roles:

### A. Admin / Restaurant Manager

The administrator will manage the restaurant's operations.

Responsibilities:

- Manage food categories.
- Add, update, and delete food items.
- Manage restaurant tables.
- View all customer orders.
- Update order statuses.
- View sales and order summaries.
- Manage customer information.

### B. Customer

Customers will interact with the restaurant's menu and ordering system.

Responsibilities:

- Register and log in.
- Browse available food items.
- View food details and prices.
- Add food items to the cart.
- Place orders.
- View their order history.
- Track order status.

### C. Staff (Optional)

If you want to implement an additional role:

- View incoming orders.
- Update order preparation status.
- Mark orders as ready or completed.

## 4. Functional Requirements

### Module 1: Authentication and Authorization

Implement a complete authentication system.

Required features:

- User registration.
- User login.
- User logout.
- Password hashing.
- Role-based access control.
- Protected pages and API endpoints.

**Note:** Customers must not be able to access admin functionalities.

### Module 2: Food Category Management

The admin should be able to manage food categories.

Examples:

- Fast Food
- Pizza
- Burger
- Drinks
- Desserts
- Rice and Meals

Required operations:

- Create category.
- View all categories.
- Update category.
- Delete category.

### Module 3: Food / Menu Management

The admin should be able to manage restaurant menu items.

Each food item should contain:

- Food name.
- Food description.
- Food image.
- Category.
- Price.
- Availability status.

Required operations:

- Add new food items.
- View all food items.
- View individual food details.
- Update food information.
- Delete food items.
- Change food availability.

Customers should only see available food items.

### Module 4: Restaurant Table Management

The admin should be able to manage restaurant tables.

Each table should contain:

- Table number.
- Seating capacity.
- Table status (Available / Reserved / Occupied).

Required operations:

- Add tables.
- View all tables.
- Update table information.
- Change table status.
- Delete tables.

### Module 5: Shopping Cart

Customers should be able to add food items to their shopping cart.

Required features:

- Add food items to cart.
- View cart items.
- Increase or decrease item quantity.
- Remove items from cart.
- Automatically calculate subtotal and total price.

**Important:** The total price must be calculated on the backend as well. Do not trust the price submitted by the frontend.

### Module 6: Order Management

Customers should be able to place food orders.

Each order should contain:

- Order number.
- Customer information.
- Ordered food items.
- Item quantities.
- Unit prices at the time of ordering.
- Total amount.
- Order date and time.
- Order status.

Order statuses:

1. Pending
2. Confirmed
3. Preparing
4. Ready
5. Completed
6. Cancelled

Required features:

- Customers can place orders.
- Customers can view their own orders.
- Admin can view all orders.
- Admin can update order status.
- Customers can view their order status.

### Module 7: Billing and Payment Management

Implement a basic billing system.

Required features:

- Generate an order bill.
- Display ordered food items.
- Calculate subtotal and total.
- Select a payment method.
- Track payment status.

Payment methods:

- Cash
- Card
- Mobile Banking

Payment statuses:

- Pending
- Paid

**Note:** Real payment gateway integration is NOT mandatory. You can implement a simulated payment process.

### Module 8: Dashboard and Reports

Create a dashboard for the restaurant administrator.

Display the following information:

- Total food items.
- Total categories.
- Total customers.
- Total orders.
- Today's orders.
- Total sales.
- Recent orders.

You can use simple cards, tables, and charts to display information.

## 5. Technical Requirements

### Backend Requirements

You must use:

- Python
- Django
- Django REST Framework
- SQLite or PostgreSQL

Additional requirements:

- Create appropriate Django models.
- Use serializers for API data handling.
- Create API endpoints using DRF.
- Implement proper URL routing.
- Use Django authentication.
- Apply permissions to protected API endpoints.
- Implement backend validation.
- Handle API errors properly.

### Frontend Requirements

You must use:

- React.js
- React Router DOM
- Axios or Fetch API
- CSS, Bootstrap, Tailwind CSS, or another CSS framework.

Additional requirements:

- Create reusable React components.
- Implement proper routing.
- Integrate backend APIs.
- Create responsive user interfaces.
- Implement loading and error states.
- Protect routes based on user roles.

### Database Requirements

Your database should contain appropriate models and relationships.

Suggested models:

1. User
2. Category
3. FoodItem
4. RestaurantTable
5. Cart
6. CartItem
7. Order
8. OrderItem
9. Payment

You may modify the database structure based on your implementation.

## 6. Suggested Application Pages

### Customer Interface

- Home Page
- Registration Page
- Login Page
- Food Menu Page
- Food Details Page
- Shopping Cart Page
- Checkout Page
- My Orders Page
- Order Details Page
- Customer Profile Page

### Admin Interface

- Admin Dashboard
- Category Management
- Food Management
- Table Management
- Customer Management
- Order Management
- Payment Management
- Sales Report

## 7. API Development

You must develop REST API endpoints for the application.

Suggested API endpoints:

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| POST | `/api/register/` | User registration |
| POST | `/api/login/` | User login |
| GET | `/api/categories/` | Get categories |
| POST | `/api/categories/` | Create category |
| GET | `/api/foods/` | Get food items |
| POST | `/api/foods/` | Create food item |
| GET | `/api/foods/:id/` | Get food details |
| PUT | `/api/foods/:id/` | Update food |
| DELETE | `/api/foods/:id/` | Delete food |
| GET | `/api/tables/` | Get restaurant tables |
| GET | `/api/orders/` | Get permitted orders |
| POST | `/api/orders/` | Place an order |
| GET | `/api/orders/:id/` | Get order details |
| PATCH | `/api/orders/:id/status/` | Update order status |
| GET | `/api/dashboard/` | Get dashboard statistics |

You are allowed to design additional endpoints as required.

## 8. Business Rules

Your application must follow these business rules:

1. Only authenticated customers can place orders.
2. Only administrators can manage food categories and menu items.
3. Customers cannot order unavailable food items.
4. Customers can only view their own orders.
5. Administrators can view all orders.
6. Order totals must be calculated on the backend.
7. Food prices must be stored in the order details at the time of purchase.
8. Order quantities must be greater than zero.
9. Customers cannot change an order's status.
10. A cancelled order must not be treated as a completed sale.

## 9. Project Submission Requirements

Each student must submit:

1. Complete Django backend source code.
2. Complete React frontend source code.
3. Database models and migrations.
4. REST API implementation.
5. GitHub repository link.
6. README.md file containing project setup instructions.
7. Screenshots of important application pages.
8. A short project demonstration.

**GitHub Requirements:**

- Create a GitHub repository.
- Maintain meaningful commit history.
- Use appropriate commit messages.
- Upload both backend and frontend source code.
- Do not upload passwords, secret keys, or other sensitive credentials.