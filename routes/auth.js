const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const db = require('../config/db'); // Aquí importa el pool con promesas

router.post('/registro', async (req, res) => {
    try {
        const { nombre, email, tel, sangre, ub, pass } = req.body;

        // Verificar si el correo ya existe
        const [usuariosExistentes] = await db.query('SELECT * FROM users WHERE email = ?', [email]);
        if (usuariosExistentes.length > 0) {
            return res.status(400).json({ error: 'Este correo ya está registrado.' });
        }

        // Encriptar contraseña
        const salt = await bcrypt.genSalt(10);
        const passwordHash = await bcrypt.hash(pass, salt);

        // Insertar en MySQL
        const [resultado] = await db.query(
            'INSERT INTO users (nombre, email, telefono, tipo_sangre, ubicacion, password_hash) VALUES (?, ?, ?, ?, ?, ?)',
            [nombre, email, tel, sangre, ub, passwordHash]
        );

        req.session.userId = resultado.insertId;
        req.session.userName = nombre;

        res.status(201).json({ redirect: '/dashboard.html' });

    } catch (error) {
        console.error('Error en registro:', error);
        res.status(500).json({ error: 'Error interno del servidor.' });
    }
});

// Ruta de Login (Ya corregida también)
router.post('/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        const [usuarios] = await db.query('SELECT * FROM users WHERE email = ?', [email]);
        
        if (usuarios.length === 0) return res.status(401).json({ error: 'Credenciales inválidas.' });

        const usuario = usuarios[0];
        const passwordValida = await bcrypt.compare(password, usuario.password_hash);
        
        if (!passwordValida) return res.status(401).json({ error: 'Credenciales inválidas.' });

        req.session.userId = usuario.id;
        req.session.userName = usuario.nombre;
        res.status(200).json({ redirect: '/dashboard.html' });
    } catch (error) {
        res.status(500).json({ error: 'Error en el login.' });
    }
});

router.get('/me', async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: 'No hay sesión' });
    try {
        const [user] = await db.query('SELECT nombre, email, telefono, tipo_sangre FROM users WHERE id = ?', [req.session.userId]);
        res.json(user[0]);
    } catch (err) {
        res.status(500).json({ error: 'Error al obtener datos' });
    }
});

router.post('/logout', (req, res) => {
    req.session.destroy();
    res.clearCookie('connect.sid');
    res.status(200).json({ mensaje: "Sesión cerrada" });
});

router.post('/solicitar', async (req, res) => {
    // Recibimos el ID de la publicación y el ID del dueño desde el cuerpo de la petición
    const { id_publicacion, id_dueno } = req.body;
    const id_solicitante = req.session.userId;

    // VALIDACIÓN 1: No solicitarse a uno mismo
    if (id_solicitante === Number(id_dueno)) {
        return res.status(400).json({ 
            error: 'Operación no permitida: No puedes solicitar tu propia publicación.' 
        });
    }

    try {
        // VALIDACIÓN 2: Insertar (el UNIQUE KEY de MySQL se encarga de los duplicados)
        await db.query(
            'INSERT INTO solicitudes (id_publicacion, id_solicitante, estado, fecha) VALUES (?, ?, "Pendiente", NOW())',
            [id_publicacion, id_solicitante]
        );

        res.json({ mensaje: "Solicitud enviada con éxito" });

    } catch (err) {
        // Si MySQL lanza el error 1062 que vimos antes
        if (err.code === 'ER_DUP_ENTRY') {
            return res.status(400).json({ error: 'Ya tienes una solicitud pendiente para este insumo.' });
        }
        console.error(err);
        res.status(500).json({ error: 'Error al procesar la solicitud' });
    }
});

module.exports = router;