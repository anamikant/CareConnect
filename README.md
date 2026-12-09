# 🏥 CareConnect - Care Service Platform

A comprehensive platform connecting care seekers with qualified care providers, featuring real-time booking, verification systems, and administrative oversight.

## 🌟 Features

- **Multi-Role System**: Care Seekers, Care Providers, and Administrators
- **Real-time Booking**: Instant booking with confirmation system
- **Verification System**: Admin-managed caregiver verification
- **Review System**: Rate and review completed services
- **Dashboard Analytics**: Comprehensive insights for all user types
- **Responsive Design**: Mobile-first design with Tailwind CSS

## 🚀 Quick Start

### Prerequisites

- **Node.js 16+** ([Download here](https://nodejs.org))
- **MySQL 8+** (Optional - demo mode available)
- **NPM** (comes with Node.js)

### Option 1: Automated Setup (Recommended)

```bash
# Clone the repository
git clone <repository-url>
cd CareConnectNew

# Run the automated startup script
node start-app.js
```

This will automatically:
- Install all dependencies
- Create environment files
- Clear cache
- Start both servers

### Option 2: Manual Setup

#### 1. Install Dependencies

```bash
# Backend
cd backend
npm install

# Frontend  
cd ../frontend
npm install
```

#### 2. Environment Configuration

**Backend (.env)**:
```env
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_password
DB_NAME=careconnect
DB_PORT=3306
PORT=5000
JWT_SECRET=your-super-secret-jwt-key
```

**Frontend (.env)**:
```env
VITE_API_BASE_URL=http://localhost:5000/api
```

#### 3. Start Servers

```bash
# Terminal 1 - Backend
cd backend
npm start

# Terminal 2 - Frontend
cd frontend
npm run dev
```

## 🔗 Access Points

- **Frontend**: http://localhost:5173
- **Backend API**: http://localhost:5000
- **API Documentation**: http://localhost:5000/api

## 👥 Default Login Credentials

| Role | Email | Password |
|------|-------|----------|
| Care Seeker | family@careconnect.com | demo123 |
| Care Provider | caregiver@careconnect.com | demo123 |
| Administrator | admin@example.com | admin123 |

## 📊 System Architecture

### Backend (Node.js + Express)

```
backend/
├── src/
│   ├── controllers/     # Business logic
│   ├── routes/         # API endpoints
│   ├── middleware/     # Auth & validation
│   ├── config/         # Database configuration
│   └── server.js       # Main server file
├── sql/               # Database schemas
└── package.json
```

### Frontend (React + Vite)

```
frontend/
├── src/
│   ├── components/     # Reusable components
│   ├── pages/         # Route components
│   ├── services/      # API integration
│   ├── context/       # State management
│   └── main.jsx       # Entry point
├── public/            # Static assets
└── package.json
```

### Database Schema

```sql
-- Core tables
users          # Authentication & basic info
careproviders  # Provider profiles & specializations
bookings       # Service bookings & scheduling
reviews        # Rating & feedback system
```

## 🔧 API Endpoints

### Authentication
- `POST /api/auth/login` - User login
- `POST /api/auth/register` - User registration
- `GET /api/auth/me` - Get current user

### Caregivers
- `GET /api/caregivers` - List all verified caregivers
- `GET /api/caregivers/:id` - Get caregiver details
- `POST /api/caregivers` - Add new caregiver (Provider only)

### Bookings
- `POST /api/bookings` - Create booking (Seeker only)
- `GET /api/bookings/my` - Get seeker bookings
- `GET /api/bookings/provider` - Get provider bookings
- `PATCH /api/bookings/:id/confirm` - Confirm booking (Provider)
- `PATCH /api/bookings/:id/cancel` - Cancel booking (Seeker)

### Reviews
- `POST /api/reviews` - Create review
- `GET /api/reviews/:resourceId` - Get reviews for caregiver

## 🛠️ Development

### Running Tests

```bash
# Backend connection test
cd backend
node test-connection.js

# System diagnostics
node diagnose.js
```

### Database Setup

```bash
# Create test users and data
cd backend
node create_test_users.js
```

### Frontend Development

```bash
cd frontend
npm run dev        # Development server
npm run build      # Production build
npm run preview    # Preview build
```

## 🔍 Troubleshooting

### Common Issues

#### 1. **OneDrive/Vite Permission Errors**
```bash
# Clear Vite cache
rm -rf frontend/node_modules/.vite

# Or move project outside OneDrive
```

#### 2. **Port Already in Use**
```bash
# Backend: Change PORT in backend/.env
PORT=5001

# Frontend: Vite auto-increments from 5173
```

#### 3. **Database Connection Issues**
- Ensure MySQL is running
- Verify credentials in `backend/.env`
- App works in demo mode without database

#### 4. **Authentication Problems**
```bash
# Clear browser storage
localStorage.clear()

# Check token in browser dev tools > Application > Local Storage
```

#### 5. **CORS Issues**
- Backend CORS configured for `localhost:5173`
- Check `VITE_API_BASE_URL` in frontend `.env`

### Debug Mode

```bash
# Enable detailed logging
DEBUG=careconnect:* npm start
```

### System Health Check

```bash
# Run comprehensive diagnostics
node diagnose.js
```

## 🔒 Security Features

- **JWT Authentication**: Secure token-based auth
- **Role-based Access**: Middleware for route protection  
- **Password Hashing**: bcrypt for secure storage
- **Input Validation**: Server-side validation
- **CORS Configuration**: Secure cross-origin requests

## 🎨 UI/UX Features

- **Responsive Design**: Mobile-first approach
- **Dark/Light Theme**: User preference support
- **Loading States**: Smooth user experience
- **Error Handling**: User-friendly error messages
- **Accessibility**: ARIA labels and keyboard navigation

## 🚀 Deployment

### Production Build

```bash
# Frontend
cd frontend
npm run build

# Backend  
cd backend
npm start
```

### Environment Variables for Production

```env
# Backend Production
NODE_ENV=production
DB_HOST=your-production-db-host
JWT_SECRET=super-secure-random-string
CORS_ORIGIN=https://your-domain.com

# Frontend Production  
VITE_API_BASE_URL=https://api.your-domain.com
```

## 📝 License

This project is licensed under the MIT License - see the LICENSE file for details.

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📞 Support

- **Issues**: [GitHub Issues](link-to-issues)
- **Documentation**: [Wiki](link-to-wiki)  
- **Email**: support@careconnect.com

## 📈 Roadmap

- [ ] Mobile app development
- [ ] Advanced analytics dashboard
- [ ] Integration with payment systems
- [ ] Multi-language support
- [ ] Video consultation features
- [ ] Background check integration

---

**Built with ❤️ using React, Node.js, and MySQL**