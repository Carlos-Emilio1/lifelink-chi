const express = require('express');
const router = express.Router();
const db = require('../config/db');
const cloudinary = require('cloudinary').v2;
const multer = require('multer');
const { CloudinaryStorage } = require('multer-storage-cloudinary');

// Configuración de Cloudinary (Usa tus datos del .env)
cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET
});

const storage = new CloudinaryStorage({
    cloudinary: cloudinary,
    params: { folder: 'lifelink_insumos' }
});
const upload = multer({ storage: storage });

// RUTA: CREAR PUBLICACIÓN
router.post('/crear', upload.single('imagen'), async (req, res) => {
    try {
        if (!req.session.userId) return res.status(401).json({ error: 'No autorizado' });

        const { nombre, cat, tp, precio, stock, lat, lng, dir } = req.body;
        const imagen_url = req.file ? req.file.path : 'https://via.placeholder.com/400';

        await db.query(
            `INSERT INTO publicaciones 
            (id_proveedor, nombre, categoria, tipo_publicacion, precio, unidades, imagen_url, latitud, longitud, direccion_text) 
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [req.session.userId, nombre, cat, tp, parseFloat(precio || 0), parseInt(stock || 1), imagen_url, parseFloat(lat), parseFloat(lng), dir]
        );

        res.json({ redirect: '/dashboard.html' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error al publicar insumo.' });
    }
});

// RUTA: INICIAR SOLICITUD/CHAT
router.post('/solicitar', async (req, res) => {
    try {
        if (!req.session.userId) return res.status(401).json({ error: 'Debes iniciar sesión.' });
        
        const { id_publicacion } = req.body;
        const id_solicitante = req.session.userId;

        // 1. Crear la solicitud en la base de datos
        const [result] = await db.query(
            'INSERT INTO solicitudes (id_solicitante, id_publicacion, estatus) VALUES (?, ?, "En Coordinación")',
            [id_solicitante, id_publicacion]
        );

        // 2. Mandamos el ID de la solicitud para que el frontend sepa a qué chat ir
        res.json({ id_solicitud: result.insertId });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error al iniciar coordinación.' });
    }
});

router.get('/mis-chats', async (req, res) => {
    const userId = req.session.userId; 
    if (!userId) return res.status(401).json({ error: "Sesión expirada" });

    try {
        const [chats] = await db.query(`
            SELECT 
                s.id_solicitud, 
                s.estatus, 
                s.id_solicitante,  -- <--- ESTO ES LO QUE FALTA
                p.nombre AS producto,
                IF(s.id_solicitante = ?, u_prov.nombre, u_sol.nombre) AS contacto
            FROM solicitudes s
            JOIN publicaciones p ON s.id_publicacion = p.id
            JOIN users u_sol ON s.id_solicitante = u_sol.id
            JOIN users u_prov ON p.id_proveedor = u_prov.id
            WHERE s.id_solicitante = ? OR p.id_proveedor = ?
        `, [userId, userId, userId]);

        res.json(chats);
    } catch (error) {
        console.error("ERROR SQL:", error); // Revisa tu terminal de VS Code
        res.status(500).json({ error: "Error en el servidor" });
    }
});

// RUTA PARA RECUPERAR EL PASADO
router.get('/chat/historial/:id_solicitud', async (req, res) => {
    try {
        const myId = req.session.userId; // Obtenido de la sesión iniciada
        const id_sol = req.params.id_solicitud;

        const [mensajes] = await db.query(`
            SELECT m.*, u.nombre AS emisor_nombre, 
            IF(m.id_emisor = ?, 1, 0) AS es_mio
            FROM mensajes m 
            JOIN users u ON m.id_emisor = u.id 
            WHERE m.id_solicitud = ? 
            ORDER BY m.fecha_envio ASC
        `, [myId, id_sol]);

        res.json(mensajes);
    } catch (error) {
        console.error("Error al cargar historial:", error);
        res.status(500).json({ error: 'Falla al leer mensajes' });
    }
});

// RUTA PARA GUARDAR MENSAJES NUEVOS
router.post('/chat/guardar', async (req, res) => {
    try {
        const { id_solicitud, contenido } = req.body;
        const id_emisor = req.session.userId; // Usuario autenticado

        await db.query('INSERT INTO mensajes (id_solicitud, id_emisor, contenido) VALUES (?, ?, ?)', 
            [id_solicitud, id_emisor, contenido]);
        res.json({ success: true });
    } catch (error) {
        console.error("Error al guardar mensaje:", error);
        res.status(500).json({ error: 'No se pudo guardar el mensaje' });
    }
});

// OBTENER HISTORIAL DE MOVIMIENTOS FINALIZADOS
router.get('/mis-movimientos', async (req, res) => {
    const userId = req.session.userId;
    try {
        const [rows] = await db.query(`
            SELECT 
                p.nombre AS producto, 
                s.fecha_creacion AS fecha,
                IF(s.id_solicitante = ?, 'RECIBIDO', 'DONADO') AS rol
            FROM solicitudes s
            JOIN publicaciones p ON s.id_publicacion = p.id_oferta_insumo
            WHERE (s.id_solicitante = ? OR p.id_proveedor = ?) 
            AND s.estatus = 'Finalizado'
            ORDER BY s.fecha_creacion DESC
        `, [userId, userId, userId]);
        
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: "Falla al consultar historial" });
    }
});

router.put('/finalizar-solicitud/:id', async (req, res) => {
    try {
        const id_sol = req.params.id;
        const id_usuario_sesion = req.session.userId; // Quién está picando el botón

        // 1. Buscamos quién es el solicitante real de esta transacción
        const [solicitud] = await db.query(
            'SELECT id_solicitante FROM solicitudes WHERE id_solicitud = ?', 
            [id_sol]
        );

        if (solicitud.length === 0) return res.status(404).json({ error: 'Solicitud no encontrada' });

        // 2. BLOQUEO: Si el que pica el botón NO es el que pidió el insumo, lo rechazamos
        if (solicitud[0].id_solicitante !== id_usuario_sesion) {
            return res.status(403).json({ 
                error: 'Solo la persona que recibe el insumo puede confirmar la entrega.' 
            });
        }

        // 3. Si todo es correcto, finalizamos
        await db.query(
            'UPDATE solicitudes SET estatus = "Finalizado" WHERE id_solicitud = ?', 
            [id_sol]
        );

        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: 'Error interno' });
    }
});

router.post('/solicitar', async (req, res) => {
    const { id_publicacion } = req.body;
    const id_solicitante = req.session.userId; // ID de Carlos desde la sesión

    try {
        // 1. Buscamos al dueño real en la base de datos
        const [rows] = await db.query('SELECT id_usuario FROM publicaciones WHERE id = ?', [id_publicacion]);
        
        if (rows.length === 0) return res.status(404).json({ error: "Publicación no encontrada" });

        const id_dueno = rows[0].id_usuario;

        // DEBUG: Esto saldrá en tu terminal de VS Code
        console.log(`Comparando: Solicitante(${id_solicitante}) vs Dueño(${id_dueno})`);

        // 2. BLOQUEO FORZADO (usamos == para ignorar si es texto o número)
        if (id_solicitante == id_dueno) {
            return res.status(400).json({ 
                error: "BLOQUEO: No puedes solicitar tu propio insumo. Revisa tu inventario en el Perfil." 
            });
        }

        // 3. Si no son iguales, insertamos
        await db.query(
            'INSERT INTO solicitudes (id_publicacion, id_solicitante, estado, fecha) VALUES (?, ?, "Pendiente", NOW())',
            [id_publicacion, id_solicitante]
        );

        res.json({ mensaje: "Solicitud enviada con éxito" });

    } catch (err) {
        if (err.code === 'ER_DUP_ENTRY') {
            return res.status(400).json({ error: "Ya habías solicitado este apoyo." });
        }
        console.error(err);
        res.status(500).json({ error: "Error interno" });
    }
});

// SUSTITUYE LAS DOS RUTAS '/todas' POR ESTA SOLA
router.get('/todas', async (req, res) => {
    // Si no hay sesión (invitado), usamos 0 para que no falle la consulta
    const miId = req.session.userId || 0; 

    try {
        // Combinamos el JOIN con el filtro de seguridad <>
        const [rows] = await db.query(`
            SELECT p.*, u.nombre as proveedor_nombre, u.telefono 
            FROM publicaciones p 
            JOIN users u ON p.id_proveedor = u.id
            WHERE p.id_proveedor <> ?`, 
            [miId]
        );
        
        res.json(rows);
    } catch (error) {
        console.error("Error en la red de insumos:", error);
        res.status(500).json({ error: 'Error al obtener la red.' });
    }
});

module.exports = router;