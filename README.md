# QR Code Generator

A modern, feature-rich QR code generator web application with customization options, logo embedding, and QR code management.

## Features

✨ **Core Features:**
- Generate QR codes from text or URLs
- Customize QR code size, colors, and error correction level
- Add logos to QR codes with scaling and padding options
- Download as PNG, SVG, or PDF
- Real-time preview with contrast ratio checking (WCAG compliance)
- Transparent background support
- Save and share QR codes with unique URLs
- View QR code history with view count tracking

🎨 **Customization:**
- Adjustable QR size (128-768px)
- Custom foreground and background colors with hex input
- 4 error correction levels (L, M, Q, H)
- Adjustable quiet zone (margin)
- Logo embedding with scale control

📊 **Management:**
- SQLite database for QR code storage
- History tracking with IP and user agent logging
- View count analytics
- Delete saved QR codes
- API endpoints for programmatic access

## Tech Stack

- **Backend:** Node.js + Express.js
- **Database:** SQLite3
- **Frontend:** Vanilla JavaScript, HTML5, CSS3
- **QR Generation:** qrcode.js library
- **PDF Export:** jsPDF library
- **File Upload:** multer

## Installation

### Prerequisites
- Node.js (v14 or higher)
- npm

### Setup

1. **Clone the repository:**
   ```bash
   git clone https://github.com/yourusername/qrcodegenerator.git
   cd qrcodegenerator
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Configure environment (optional):**
   ```bash
   cp .env.example .env
   ```
   Edit `.env` to customize port and other settings.

4. **Start the server:**
   ```bash
   npm start
   ```
   The app will be available at `http://localhost:3000`

For development with auto-reload:
```bash
npm run dev
```

## Usage

### Web Interface
1. Open `http://localhost:3000` in your browser
2. Enter text or URL in the input field
3. Customize colors, size, and other options
4. Preview updates in real-time
5. Download as PNG, SVG, or PDF
6. Click "Save & Get Share Link" to save and share

### API Endpoints

#### Generate QR Code
```bash
POST /api/generate
Content-Type: application/json

{
  "text": "https://example.com",
  "size": 256,
  "ecc": "M",
  "margin": 2,
  "fgColor": "#111827",
  "bgColor": "#ffffff",
  "transparentBg": false,
  "logoScale": 20,
  "logoPad": true
}
```

#### Save QR Code
```bash
POST /api/save
Content-Type: application/json

{
  "text": "https://example.com",
  "size": 256,
  "ecc": "M",
  "margin": 2,
  "fgColor": "#111827",
  "bgColor": "#ffffff",
  "transparentBg": false
}

Response: { "success": true, "id": "uuid", "shareUrl": "/qr/uuid" }
```

#### Get QR Code Details
```bash
GET /api/qr/:id
```

#### Get History
```bash
GET /api/history?limit=20
```

#### Delete QR Code
```bash
DELETE /api/qr/:id
```

#### Health Check
```bash
GET /api/health
```

## Environment Variables

Create a `.env` file (copy from `.env.example`):

```env
PORT=3000
NODE_ENV=development
MAX_TEXT_LENGTH=2953
MAX_FILE_SIZE=5242880
RATE_LIMIT_WINDOW=15
RATE_LIMIT_MAX_REQUESTS=100
```

## File Structure

```
qrcodegenerator/
├── index.html              # Main application page
├── history.html            # QR history/dashboard page
├── qr-viewer.html          # Shared QR code viewer
├── style.css               # Application styles
├── script.js               # Frontend logic
├── history.js              # History page logic
├── server.js               # Express backend
├── package.json            # Dependencies
├── .env.example            # Environment variables template
├── .gitignore              # Git ignore rules
├── README.md               # This file
├── qrcodes.db              # SQLite database (generated)
├── uploads/
│   └── logos/              # Uploaded logo files
└── vendor/
    ├── qrcode.min.js       # QR code library
    └── jspdf.umd.min.js    # PDF export library
```

## Security

- Input validation for text length (max 2953 characters by default)
- File upload validation (5MB limit, image files only)
- SQL injection protection via parameterized queries
- Rate limiting on API endpoints
- CORS configured (restrict origins in production)
- XSS protection through proper escaping

## Performance

- Client-side QR generation for fast preview
- Server-side generation available for large batches
- Database optimized with indexed queries
- Static file caching for production

## Deployment

### Heroku
```bash
git push heroku main
```

### Docker
```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
EXPOSE 3000
CMD ["npm", "start"]
```

### Environment Setup for Production
```env
NODE_ENV=production
PORT=3000
RATE_LIMIT_MAX_REQUESTS=100
```

## Troubleshooting

**"Connection Failed" Error**
- Ensure the backend server is running on `http://localhost:3000`
- Access the app through the server, not directly from the file system

**"Failed to generate QR"**
- Check that input text is not too long
- Try refreshing the page

**Database Errors**
- Ensure write permissions in the project directory
- Check that `qrcodes.db` is not locked

## Future Enhancements

- [ ] User authentication and personal QR libraries
- [ ] Batch QR code generation
- [ ] QR code templates and themes
- [ ] Advanced analytics dashboard
- [ ] API key management
- [ ] Export history as CSV
- [ ] Dynamic QR codes
- [ ] Mobile app with offline support

## License

MIT License - See LICENSE file for details

## Support

For issues or questions:
- Open an issue on GitHub
- Check existing issues for solutions
- Review the API documentation above

---

Made with ❤️ for the QR code community
{
  "text": "https://example.com",
  "size": 256,
  "ecc": "M",
  "margin": 2,
  "fgColor": "#111827",
  "bgColor": "#ffffff",
  "transparentBg": false
}
```

### `POST /api/generate/svg`
Generate QR code as SVG.

### `POST /api/save`
Save QR code to database and get shareable link.

### `GET /api/qr/:id`
Get QR code details by ID.

### `GET /api/history?limit=20`
Get recently generated QR codes.

### `DELETE /api/qr/:id`
Delete a QR code.

### `POST /api/upload/logo`
Upload a logo image (multipart/form-data).

## Database

Uses SQLite (`qrcodes.db`) to store:
- QR code configurations
- Generation history
- View analytics

## Project Structure

```
qrcodegenerator/
├── index.html          # Frontend UI
├── script.js           # Frontend logic
├── style.css           # Styles
├── server.js           # Backend server
├── package.json        # Dependencies
├── qr-viewer.html      # QR code viewer page
├── vendor/             # Local JS libraries
└── uploads/            # Uploaded logos
```

## Environment Variables

- `PORT` - Server port (default: 3000)

## License

MIT
