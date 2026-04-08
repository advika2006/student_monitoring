# Student Monitoring System

A professional real-time student progress monitoring system with separate dashboards for students and administrators.

## Features

### Student Dashboard
- **Easy Login**: Students simply enter their name to get started
- **Progress Tracking**: Visual interface to track completion of learning levels
- **Real-time Updates**: Progress is saved and updated in real-time
- **Beautiful UI**: Modern, responsive design with animations and transitions

### Admin Dashboard
- **Full Overview**: Monitor all students and their progress
- **Real-time Monitoring**: See live updates as students progress
- **Student Management**: View detailed progress for each student
- **Progress Control**: Admin can modify student progress levels
- **Reset Functionality**: Reset individual student progress
- **Statistics**: Comprehensive statistics and analytics

### Technical Features
- **Real-time Communication**: WebSocket integration for live updates
- **Secure Authentication**: JWT-based authentication system
- **Database**: SQLite database for data persistence
- **Modern UI**: Tailwind CSS with glass morphism effects
- **Responsive Design**: Works on all devices

## Quick Start

### 1. Install Dependencies
```bash
npm install
```

### 2. Start the Server
```bash
npm start
```

### 3. Open in Browser
Navigate to: http://localhost:3000

## Login Credentials

### Student Access
- Enter any name (e.g., "John Doe")
- Select "Student" role
- Click login to start tracking progress

### Admin Access
- Enter username: "admin"
- Select "Admin" role
- Click login to access admin dashboard

## Usage Instructions

### For Students
1. Enter your name and select "Student" role
2. View your learning levels in the dashboard
3. Click on each level to update your status:
   - Not Started
   - In Progress
   - Completed
4. Your progress is automatically saved and updated in real-time

### For Admins
1. Login with admin credentials
2. View all students in the main dashboard
3. Monitor overall statistics and progress
4. Click "View" to see detailed progress for any student
5. Modify student progress using dropdown menus
6. Reset student progress if needed
7. All changes are updated in real-time

## Project Structure

```
student-monitoring-system/
|-- server.js              # Backend server and API
|-- package.json           # Dependencies and scripts
|-- monitoring.db          # SQLite database (auto-created)
|-- public/
|   |-- index.html         # Main HTML file
|   |-- app.js            # Frontend JavaScript
```

## API Endpoints

### Authentication
- `POST /api/login` - Login for students and admins

### Student APIs
- `GET /api/levels` - Get all learning levels
- `GET /api/student/progress/:studentId` - Get student progress
- `POST /api/student/progress` - Update student progress

### Admin APIs
- `GET /api/admin/students` - Get all students with progress
- `GET /api/admin/student/:studentId/progress` - Get detailed student progress
- `POST /api/admin/update-progress` - Update student progress (admin)
- `POST /api/admin/reset-student/:studentId` - Reset student progress

## Database Schema

The system uses SQLite with three main tables:
- **students**: Student information
- **levels**: Learning levels/tasks
- **progress**: Student progress tracking
- **admins**: Administrator accounts

## Real-time Features

The application uses Socket.IO for real-time updates:
- Student progress changes are immediately reflected in admin dashboard
- Multiple admin users see synchronized data
- No need to refresh pages for updates

## Customization

### Adding New Levels
Levels are automatically created on first run. To add more levels:
1. Access the SQLite database directly
2. Insert new records into the `levels` table

### Modifying UI
The frontend uses Tailwind CSS for styling. Modify the CSS classes in `public/index.html` and `public/app.js` to customize the appearance.

## Security Notes

- In production, change the JWT_SECRET in server.js
- The admin password is hashed using bcrypt
- Consider adding rate limiting for API endpoints
- Use HTTPS in production environments

## Troubleshooting

### Database Issues
If the database doesn't initialize properly:
1. Delete the `monitoring.db` file
2. Restart the server to recreate the database

### Port Issues
If port 3000 is in use:
1. Set a different PORT environment variable
2. Or modify the PORT constant in server.js

### Real-time Updates Not Working
1. Check that WebSocket connections are established
2. Verify browser console for any Socket.IO errors
3. Ensure firewall isn't blocking WebSocket connections

## Technologies Used

- **Backend**: Node.js, Express.js, Socket.IO
- **Database**: SQLite3
- **Frontend**: HTML5, JavaScript, Tailwind CSS
- **Authentication**: JWT, bcryptjs
- **Real-time**: Socket.IO WebSockets

## License

MIT License - Feel free to use and modify for your needs.
