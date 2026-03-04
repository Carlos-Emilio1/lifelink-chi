const express = require('express');
const path = require('path');
const http = require('http');
const { Server } = require('socket.io');
const session = require('express-session');
const cloudinary = require('cloudinary').v2; // Agregado para manejo de imágenes
require('dotenv').config();

const app = express();
const server = http.createServer(app);

// 1. CONFIGURACIÓN DE CLOUDINARY (Usa tus llaves del .env)
cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET
});

// 2. INICIALIZACIÓN DE SOCKET.IO
const io = new Server(server, {
    cors: { origin: "*", methods: ["GET", "POST"] }
});

// 3. CONFIGURACIÓN DE SESIÓN (Variable compartida)
const sessionMiddleware = session({
    secret: process.env.SESSION_SECRET || 'lifelink_ultra_secret_key_2026',
    resave: false,
    saveUninitialized: false,
    cookie: { secure: false, httpOnly: true }
});

// 4. MIDDLEWARES DE EXPRESS
app.use(sessionMiddleware);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// 5. COMPARTIR SESIÓN CON SOCKET.IO (Middleware "Wrap")
const wrap = middleware => (socket, next) => middleware(socket.request, {}, next);
io.use(wrap(sessionMiddleware));

// ==========================================
// CONEXIÓN DE RUTAS (API)
// ==========================================
const authRoutes = require('./routes/auth');
const pubRoutes = require('./routes/publicaciones');

app.use('/api/auth', authRoutes);
app.use('/api/publicaciones', pubRoutes);

// Ruta principal para cargar el Home (index.html)
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ==========================================
// LÓGICA DE CHAT EN TIEMPO REAL (SOCKET.IO)
// ==========================================
io.on('connection', (socket) => {
    // Obtenemos el nombre del usuario desde la sesión de Express
    const userName = socket.request.session.userName || "Invitado";
    console.log(`⚡ Nodo conectado: ${userName}`);

    // Unirse a una sala (room) específica
    socket.on('join', (data) => {
        socket.join(data.room);
        console.log(`📡 Nodo ${userName} unido a sala: ${data.room}`);
    });

    // Enviar y recibir mensajes
    socket.on('enviar_mensaje', (data) => {
        io.to(data.room).emit('nuevo_mensaje', { 
            msg: data.msg, 
            user: userName,
            id_sender: socket.id 
        });
    });

    socket.on('disconnect', () => {
        console.log(`❌ Nodo ${userName} desconectado`);
    });
});

// ==========================================
// ARRANQUE DEL SERVIDOR
// ==========================================
const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
    console.log('==================================================');
    console.log(`🚀 LIFELINK MAESTRO CORRIENDO EN PORT: ${PORT}`);
    console.log(`🔗 URL: http://localhost:${PORT}`);
    console.log('==================================================');
});