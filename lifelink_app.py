import eventlet
# Parcheo obligatorio para estabilidad de WebSockets en Render
eventlet.monkey_patch()

import os
import jinja2
from datetime import datetime
from flask import Flask, render_template, request, redirect, url_for, flash
from flask_sqlalchemy import SQLAlchemy
from flask_login import LoginManager, UserMixin, login_user, login_required, logout_user, current_user
from werkzeug.security import generate_password_hash, check_password_hash
from flask_socketio import SocketIO, emit, join_room
import cloudinary
import cloudinary.uploader

# --- CONFIGURACIÓN CLOUDINARY ---
cloudinary.config(
  cloud_name = os.environ.get('CLOUDINARY_CLOUD_NAME'),
  api_key = os.environ.get('CLOUDINARY_API_KEY'),
  api_secret = os.environ.get('CLOUDINARY_API_SECRET'),
  secure = True
)

# ==========================================
# 1. DEFINICIÓN DE PLANTILLAS (STRINGS)
# ==========================================

base_t = """
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>LifeLink - Red Médica</title>
    <script src="https://cdn.tailwindcss.com"></script>
    <link href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css" rel="stylesheet">
    <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
    <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
    <script src="https://cdnjs.cloudflare.com/ajax/libs/socket.io/4.0.1/socket.io.js"></script>
    <style>
        :root { --brand: #0ea5e9; --brand-dark: #0369a1; }
        .bg-brand { background-color: var(--brand); }
        .text-brand { color: var(--brand); }
        .btn-medical { background-color: var(--brand); color: white; transition: all 0.2s; border-radius: 0.5rem; font-weight: 700; text-transform: uppercase; }
        .btn-medical:hover { background-color: var(--brand-dark); transform: translateY(-1px); }
        #map { height: 250px; width: 100%; border-radius: 1rem; z-index: 10; border: 1px solid #e2e8f0; }
        .custom-scrollbar::-webkit-scrollbar { width: 4px; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #e2e8f0; border-radius: 10px; }
    </style>
</head>
<body class="bg-slate-50 flex flex-col min-h-screen font-sans text-slate-900 uppercase font-bold italic">
    <nav class="bg-white border-b border-slate-200 sticky top-0 z-50">
        <div class="max-w-7xl mx-auto px-4 h-14 flex justify-between items-center">
            <div class="flex items-center gap-6">
                <a href="/" class="flex items-center gap-2">
                    <div class="bg-brand p-1.5 rounded-lg shadow-sm">
                         <svg width="18" height="18" viewBox="0 0 100 100" fill="none" stroke="white" stroke-width="12">
                            <path d="M10 50 L30 50 L40 20 L60 80 L70 50 L90 50" stroke-linecap="round" stroke-linejoin="round"/>
                         </svg>
                    </div>
                    <span class="font-black text-base text-slate-800 tracking-tighter italic">LifeLink</span>
                </a>
                <div class="hidden md:flex gap-4">
                    <a href="{{ url_for('buscar') }}" class="text-[9px] text-slate-400 hover:text-brand transition">Explorar</a>
                    {% if current_user.is_authenticated %}
                    <a href="{{ url_for('publicar') }}" class="text-[9px] text-slate-400 hover:text-brand transition">Publicar</a>
                    <a href="{{ url_for('dashboard') }}" class="text-[9px] text-slate-400 hover:text-brand transition tracking-widest">Gestión</a>
                    {% endif %}
                </div>
            </div>
            <div class="flex items-center gap-3">
                {% if current_user.is_authenticated %}
                    <a href="{{ url_for('perfil') }}" class="w-7 h-7 rounded bg-brand text-white flex items-center justify-center text-[10px] shadow-sm italic">{{ current_user.nombre[0] | upper }}</a>
                    <a href="{{ url_for('logout') }}" class="text-[8px] text-red-400">Salir</a>
                {% else %}
                    <a href="{{ url_for('login') }}" class="text-[9px] text-slate-400">Login</a>
                    <a href="{{ url_for('registro') }}" class="btn-medical px-3 py-1.5 text-[9px]">Unirse</a>
                {% endif %}
            </div>
        </div>
    </nav>
    <main class="flex-grow">
        {% with messages = get_flashed_messages() %}
          {% if messages %}
            {% for message in messages %}
              <div class="max-w-2xl mx-auto mt-4 px-4">
                <div class="p-2 rounded-lg bg-blue-50 text-blue-700 border border-blue-100 text-[8px] flex items-center gap-2 uppercase">
                   <i class="fas fa-info-circle"></i> {{ message }}
                </div>
              </div>
            {% endfor %}
          {% endif %}
        {% endwith %}
        {% block content %}{% endblock %}
    </main>
    <footer class="py-6 bg-white border-t border-slate-100 flex flex-col items-center gap-3 text-[7px] text-slate-400 uppercase italic">
        <div class="flex gap-6">
            <a href="{{ url_for('politicas') }}" class="hover:text-brand transition">Aviso Privacidad</a>
            <a href="{{ url_for('reglas') }}" class="hover:text-brand transition">Reglas Red</a>
            <a href="{{ url_for('soporte') }}" class="hover:text-brand transition tracking-widest">Soporte Técnico</a>
        </div>
        <p class="tracking-[0.2em]">LifeLink • TechPulse Solutions • 2026</p>
    </footer>
</body>
</html>
"""

home_t = """
{% extends "base.html" %}
{% block content %}
<div class="min-h-[70vh] flex items-center bg-white italic">
    <div class="max-w-6xl mx-auto px-4 grid lg:grid-cols-2 gap-8 items-center">
        <div class="text-left">
            <h1 class="text-4xl font-black text-slate-900 leading-none mb-4 uppercase">TECNOLOGÍA QUE <br><span class="text-brand">CONECTA VIDAS.</span></h1>
            <p class="text-sm text-slate-400 max-w-md mb-8 italic">Red coordinada profesional para la gestión de donaciones altruistas de sangre, fármacos y equipo médico especializado.</p>
            <a href="{{ url_for('buscar') }}" class="btn-medical px-8 py-3 text-sm shadow-xl inline-flex items-center gap-2 italic">
                <i class="fas fa-satellite-dish"></i> Entrar a la Red
            </a>
        </div>
        <div class="hidden lg:block relative">
            <img class="rounded-3xl shadow-2xl border-4 border-slate-50 w-full h-[400px] object-cover" src="https://images.unsplash.com/photo-1516549655169-df83a0774514?auto=format&fit=crop&q=80&w=1000">
        </div>
    </div>
</div>
{% endblock %}
"""

dashboard_t = """
{% extends "base.html" %}
{% block content %}
<div class="max-w-6xl mx-auto py-10 px-4 italic uppercase">
    <div class="flex justify-between items-end mb-8">
        <div>
            <h1 class="text-3xl font-black text-slate-900 tracking-tighter uppercase italic">MI <span class="text-brand">PANEL.</span></h1>
            <p class="text-[8px] text-slate-400 mt-1">OPERADOR NODO: {{ current_user.nombre }}</p>
        </div>
        <a href="{{ url_for('publicar') }}" class="btn-medical px-5 py-2 text-[9px] shadow-sm">Nueva Publicación</a>
    </div>

    {% if stats %}
    <div class="mb-10 bg-slate-900 p-6 rounded-2xl text-white shadow-xl italic">
        <h3 class="text-[10px] mb-4 text-brand uppercase tracking-widest italic"><i class="fas fa-shield-halved mr-2"></i> Auditoría Global Maestro</h3>
        <div class="grid grid-cols-3 gap-4 text-center">
            <div class="bg-white/5 p-3 rounded-lg"><p class="text-xl font-black text-brand">{{ stats.total_usuarios }}</p><p class="text-[6px] text-slate-500">NODOS</p></div>
            <div class="bg-white/5 p-3 rounded-lg"><p class="text-xl font-black text-emerald-400">{{ stats.total_publicaciones }}</p><p class="text-[6px] text-slate-500">ITEMS</p></div>
            <div class="bg-white/5 p-3 rounded-lg"><p class="text-xl font-black text-amber-400">{{ stats.total_tickets }}</p><p class="text-[6px] text-slate-500">AYUDA</p></div>
        </div>
        {% if tickets %}
        <div class="mt-6 border-t border-white/10 pt-4 space-y-2">
            <h4 class="text-[7px] text-slate-500 uppercase">Solicitudes de Soporte:</h4>
            {% for t in tickets %}
            <div class="bg-white/5 p-2 rounded text-[7px] border border-white/5">
                <span class="text-brand">DE: {{ t.usuario.nombre }}</span> | {{ t.mensaje }}
            </div>
            {% endfor %}
        </div>
        {% endif %}
    </div>
    {% endif %}

    <div class="grid lg:grid-cols-2 gap-10">
        <div>
            <h4 class="text-[9px] text-slate-300 uppercase tracking-widest mb-4 italic">Peticiones Entrantes (Vendedor)</h4>
            {% for s in solicitudes_recibidas %}
            <div class="bg-white p-5 rounded-2xl border border-slate-100 flex justify-between items-center shadow-sm mb-4">
                <div>
                    <span class="text-[6px] bg-blue-50 text-brand px-1.5 py-0.5 rounded font-black uppercase">{{ s.estatus }}</span>
                    <p class="text-sm font-black mt-1 uppercase italic">{{ s.publicacion.nombre }}</p>
                    <p class="text-[7px] text-slate-400 uppercase">Pago: {{ s.metodo_pago }} | De: {{ s.solicitante.nombre }}</p>
                </div>
                <a href="{{ url_for('chat', id_solicitud=s.id_solicitud) }}" class="btn-medical px-4 py-2 text-[8px] shadow-sm italic">Coordinar</a>
            </div>
            {% else %}
            <p class="text-slate-200 text-[8px] uppercase italic">Sin actividad operativa entrante.</p>
            {% endfor %}
        </div>

        <div>
            <h4 class="text-[9px] text-slate-300 uppercase tracking-widest mb-4 italic">Tus Solicitudes (Comprador)</h4>
            {% for s in solicitudes_enviadas %}
            <div class="bg-white p-5 rounded-2xl border border-slate-100 flex justify-between items-center shadow-sm mb-4">
                <div>
                    <span class="text-[6px] bg-emerald-50 text-emerald-500 px-1.5 py-0.5 rounded font-black uppercase">Enviado</span>
                    <p class="text-sm font-black mt-1 uppercase italic">{{ s.publicacion.nombre }}</p>
                    <p class="text-[7px] text-slate-400 uppercase">Donante: {{ s.publicacion.proveedor.nombre }}</p>
                </div>
                <a href="{{ url_for('chat', id_solicitud=s.id_solicitud) }}" class="btn-medical px-4 py-2 text-[8px] bg-emerald-500 hover:bg-emerald-600 shadow-sm italic">Abrir Chat</a>
            </div>
            {% else %}
            <p class="text-slate-200 text-[8px] uppercase italic">No has solicitado recursos aún.</p>
            {% endfor %}
        </div>
    </div>
</div>
{% endblock %}
"""

checkout_t = """
{% extends "base.html" %}
{% block content %}
<div class="max-w-md mx-auto py-16 px-4 uppercase font-black italic">
    <div class="bg-white p-10 rounded-3xl shadow-xl border border-slate-100 text-center">
        <h2 class="text-3xl tracking-tighter">Validación de <br><span class="text-brand">Recurso.</span></h2>
        
        <div class="bg-slate-50 p-6 rounded-2xl my-8 border border-slate-100 shadow-inner">
            <img src="{{ pub.imagen_url }}" class="w-32 h-32 rounded-xl mx-auto mb-4 object-cover shadow-lg border-2 border-white">
            <h3 class="text-xl text-slate-800 uppercase italic">{{ pub.nombre }}</h3>
            <p class="text-[10px] text-brand uppercase italic">{{ pub.categoria }}</p>
            <p class="text-[7px] text-slate-400 mt-2 uppercase">Ubicación de entrega: {{ pub.direccion_text }}</p>
        </div>

        <form action="{{ url_for('procesar_transaccion', id=pub.id_oferta_insumo) }}" method="POST" class="text-left space-y-6">
            <div>
                <label class="block text-[8px] text-slate-400 mb-2 uppercase italic">MÉTODO DE COORDINACIÓN:</label>
                <div class="space-y-3">
                    <label class="flex items-center gap-3 p-3 bg-slate-50 rounded-xl cursor-pointer hover:border-brand border-2 border-transparent transition-all">
                        <input type="radio" name="mp" value="Tarjeta" required>
                        <span class="text-[9px] font-black italic uppercase">Tarjeta (Auditoría TechPulse)</span>
                    </label>
                    <label class="flex items-center gap-3 p-3 bg-slate-50 rounded-xl cursor-pointer hover:border-brand border-2 border-transparent transition-all">
                        <input type="radio" name="mp" value="Efectivo">
                        <span class="text-[9px] font-black italic uppercase">Efectivo (Contra entrega)</span>
                    </label>
                </div>
            </div>
            <button class="w-full btn-medical py-4 rounded-xl text-sm shadow-lg mt-4 italic">Confirmar Transferencia</button>
        </form>
    </div>
</div>
{% endblock %}
"""

search_t = """
{% extends "base.html" %}
{% block content %}
<div class="max-w-7xl mx-auto py-10 px-4 uppercase font-black italic">
    <h2 class="text-4xl font-black italic leading-none mb-10">RED DE <span class="text-brand italic">INSUMOS.</span></h2>
    <div class="grid md:grid-cols-3 gap-8">
        {% for item in resultados %}
        <div class="bg-white rounded-[2rem] border border-slate-100 shadow-sm overflow-hidden hover:shadow-xl transition-all group italic">
            <img src="{{ item.imagen_url }}" class="w-full h-48 object-cover grayscale group-hover:grayscale-0 transition-all duration-500">
            <div class="p-6">
                <h3 class="text-xl tracking-tighter italic">{{ item.nombre }} ({{ item.unidades }} UD)</h3>
                <p class="text-[8px] text-brand mt-1 italic">{{ item.categoria }}</p>
                <p class="text-[7px] text-slate-400 mt-2 truncate italic uppercase"><i class="fas fa-location-dot"></i> {{ item.direccion_text }}</p>
                <div class="flex justify-between items-center mt-6">
                    <span class="text-2xl font-black italic">{% if item.precio > 0 %} ${{ item.precio }} {% else %} GRATIS {% endif %}</span>
                    <a href="{{ url_for('confirmar_compra', id=item.id_oferta_insumo) }}" class="text-brand"><i class="fas fa-arrow-right text-xl"></i></a>
                </div>
            </div>
        </div>
        {% else %}
        <p class="col-span-full py-20 text-center text-slate-300 italic">No hay registros activos en la red.</p>
        {% endfor %}
    </div>
</div>
{% endblock %}
"""

chat_t = """
{% extends "base.html" %}
{% block content %}
<div class="max-w-2xl mx-auto py-6 h-[75vh] flex flex-col uppercase font-black italic">
    <div class="bg-brand p-4 text-white rounded-t-3xl flex justify-between items-center shadow-lg relative z-10">
        <p class="text-[9px]">Canal Seguro: {{ solicitud.publicacion.nombre }}</p>
        <a href="{{ url_for('dashboard') }}"><i class="fas fa-times text-xs"></i></a>
    </div>
    <div id="chat-box" class="flex-1 bg-white border-x p-8 overflow-y-auto space-y-4 custom-scrollbar">
        {% for m in historial %}
        <div class="flex {{ 'justify-end' if m.id_emisor == current_user.id else 'justify-start' }}">
            <div class="{{ 'bg-brand text-white' if m.id_emisor == current_user.id else 'bg-slate-100 text-slate-700' }} p-3 rounded-2xl max-w-[85%] text-[9px] shadow-sm italic">
                <p class="font-black mb-1 opacity-50 uppercase">{{ m.nombre_emisor }}</p>
                <p class="uppercase font-bold">{{ m.contenido }}</p>
            </div>
        </div>
        {% endfor %}
    </div>
    <div class="p-4 bg-white border rounded-b-3xl flex gap-3 shadow-xl">
        <input id="mi" placeholder="ESCRIBIR..." class="flex-1 p-3 bg-slate-50 rounded-xl border-none text-[9px] outline-none italic">
        <button onclick="send()" class="bg-brand text-white w-10 h-10 rounded-xl shadow-xl hover:scale-110 transition-transform"><i class="fas fa-paper-plane"></i></button>
    </div>
</div>
<script>
    const s=io(); const r="{{ solicitud.id_solicitud }}"; const u="{{ current_user.nombre }}"; 
    s.emit('join',{room:r}); 
    s.on('nuevo_mensaje',function(d){ 
        const box=document.getElementById('chat-box'); 
        const isMe=d.user===u; 
        const div=document.createElement('div'); 
        div.className=`flex ${isMe?'justify-end':'justify-start'}`; 
        div.innerHTML=`<div class="${isMe?'bg-brand text-white':'bg-slate-100 text-slate-700'} p-4 rounded-2xl max-w-[85%] text-[9px] shadow-sm italic"><p class="font-black mb-1 opacity-50 uppercase">${d.user}</p><p class="uppercase font-bold">${d.msg}</p></div>`; 
        box.appendChild(div); box.scrollTop=box.scrollHeight; 
    }); 
    function send(){ 
        const i=document.getElementById('mi'); 
        if(i.value.trim()){ s.emit('enviar_mensaje',{msg:i.value,room:r}); i.value=''; } 
    }
</script>
{% endblock %}
"""

# ==========================================
# 2. LÓGICA DE SERVIDOR Y MODELOS
# ==========================================
app = Flask(__name__)
app.config['SECRET_KEY'] = 'lifelink_master_pro_v10_ultimate_fix'
# Detección de base de datos para Render o Local
db_url = os.environ.get('DATABASE_URL', 'sqlite:///lifelink.db')
if db_url.startswith("postgres://"):
    db_url = db_url.replace("postgres://", "postgresql://", 1)
app.config['SQLALCHEMY_DATABASE_URI'] = db_url
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False

db = SQLAlchemy(app)
login_manager = LoginManager(app)
login_manager.login_view = 'login'

class User(UserMixin, db.Model):
    __tablename__ = 'users_v10'
    id = db.Column(db.Integer, primary_key=True)
    nombre = db.Column(db.String(100), nullable=False)
    email = db.Column(db.String(100), unique=True, nullable=False)
    telefono = db.Column(db.String(20))
    tipo_sangre = db.Column(db.String(10))
    ubicacion = db.Column(db.String(100))
    password_hash = db.Column(db.String(255), nullable=False)
    def get_id(self): return str(self.id)

class Publicacion(db.Model):
    __tablename__ = 'items_v10'
    id_oferta_insumo = db.Column(db.Integer, primary_key=True)
    id_proveedor = db.Column(db.Integer, db.ForeignKey('users_v10.id'))
    nombre = db.Column(db.String(100), nullable=False)
    categoria = db.Column(db.String(50))
    tipo_publicacion = db.Column(db.String(50))
    precio = db.Column(db.Float, default=0.0)
    unidades = db.Column(db.Integer, default=1)
    imagen_url = db.Column(db.String(500))
    latitud = db.Column(db.Float)
    longitud = db.Column(db.Float)
    direccion_text = db.Column(db.String(500))
    proveedor = db.relationship('User', backref='items')

class Solicitud(db.Model):
    __tablename__ = 'orders_v10'
    id_solicitud = db.Column(db.Integer, primary_key=True)
    id_solicitante = db.Column(db.Integer, db.ForeignKey('users_v10.id'))
    id_publicacion = db.Column(db.Integer, db.ForeignKey('items_v10.id_oferta_insumo'))
    metodo_pago = db.Column(db.String(50))
    estatus = db.Column(db.String(50), default='En Coordinación')
    solicitante = db.relationship('User', backref='solicitudes_enviadas')
    publicacion = db.relationship('Publicacion', backref='solicitudes_recibidas')

class Mensaje(db.Model):
    __tablename__ = 'mensajes_v10'
    id = db.Column(db.Integer, primary_key=True)
    id_solicitud = db.Column(db.Integer, db.ForeignKey('orders_v10.id_solicitud'))
    id_emisor = db.Column(db.Integer)
    nombre_emisor = db.Column(db.String(100))
    contenido = db.Column(db.Text)
    fecha = db.Column(db.DateTime, default=datetime.utcnow)

class Ticket(db.Model):
    __tablename__ = 'tickets_v10'
    id = db.Column(db.Integer, primary_key=True)
    id_usuario = db.Column(db.Integer, db.ForeignKey('users_v10.id'))
    mensaje = db.Column(db.Text)
    fecha = db.Column(db.DateTime, default=datetime.utcnow)
    usuario = db.relationship('User', backref='tickets')

# CARGADOR DE PLANTILLAS CORREGIDO
app.jinja_loader = jinja2.DictLoader({
    'base.html': base_t,
    'home.html': home_t,
    'dashboard.html': dashboard_t,
    'search.html': search_t,
    'checkout.html': checkout_t,
    'chat.html': chat_t,
    'login.html': """{% extends "base.html" %}{% block content %}<div class="max-w-md mx-auto py-20 text-center uppercase font-black italic"><h2>Acceso</h2><form method="POST" class="mt-8 space-y-4 italic"><input name="email" type="email" placeholder="CORREO" required class="w-full p-4 border rounded-xl text-xs"><input name="password" type="password" placeholder="CONTRASEÑA" required class="w-full p-4 border rounded-xl text-xs"><button class="w-full btn-medical py-4 text-sm mt-4 italic">Entrar</button></form></div>{% endblock %}""",
    'register.html': """{% extends "base.html" %}{% block content %}<div class="max-w-xl mx-auto py-12 px-4 uppercase font-black italic"><div class="bg-white p-8 rounded-3xl shadow-xl border"><h2>Registro Nodo</h2><form method="POST" class="grid grid-cols-2 gap-4 mt-6 italic"><input name="nombre" placeholder="NOMBRE" required class="col-span-2 p-3 border rounded-xl text-xs"><select name="sangre" required class="p-3 border rounded-xl text-[9px]"><option value="">SANGRE</option><option>O+</option><option>O-</option><option>A+</option><option>A-</option><option>B+</option><option>B-</option><option>AB+</option><option>AB-</option></select><input name="tel" placeholder="WHATSAPP" required class="p-3 border rounded-xl text-xs"><input name="ub" placeholder="CIUDAD" required class="p-3 border rounded-xl text-xs"><input name="email" type="email" placeholder="CORREO" required class="p-3 border rounded-xl text-xs"><input name="pass" type="password" placeholder="CONTRASEÑA" required class="col-span-2 p-3 border rounded-xl text-xs"><button class="col-span-2 btn-medical py-4 text-sm mt-4 italic">Unirse</button></form></div></div>{% endblock %}""",
    'publish.html': """{% extends "base.html" %}{% block content %}<div class="max-w-4xl mx-auto py-10 px-4 uppercase font-black italic"><div class="bg-white rounded-3xl shadow-xl p-8 border"><h2>PUBLICAR</h2><form method="POST" enctype="multipart/form-data" class="space-y-6 mt-6 italic"><div class="grid md:grid-cols-2 gap-6"><div><label class="block text-[8px] mb-2 uppercase italic">Foto Real</label><input type="file" name="imagen" required class="text-[8px]"></div><div class="space-y-4"><div><input name="nombre" placeholder="DENOMINACIÓN" required class="w-full p-3 border rounded-xl text-xs"></div><div class="grid grid-cols-2 gap-2"><select name="cat" class="p-3 border rounded-xl text-[8px]"><option>Sangre</option><option>Farmacia</option><option>Insumo</option></select><select name="tp" onchange="const p=document.getElementById('p_in'); p.disabled=(this.value==='Donacion');" class="p-3 border rounded-xl text-[8px]"><option value="Donacion">Donación</option><option value="Venta">Venta</option></select></div><div class="grid grid-cols-2 gap-2"><input id="p_in" name="precio" type="number" step="0.01" value="0.00" disabled class="p-3 border rounded-xl text-xs" placeholder="PRECIO"><input name="stock" type="number" value="1" min="1" required class="p-3 border rounded-xl text-xs" placeholder="UNIDADES"></div></div></div><div id="map"></div><input type="hidden" id="lt" name="lat"><input type="hidden" id="lg" name="lng"><input id="dir" name="dir" readonly placeholder="CLIC EN MAPA PARA DIRECCIÓN" class="w-full p-3 bg-blue-50 border-none rounded-xl text-[8px] text-brand italic"><button class="w-full btn-medical py-4 text-sm shadow-lg italic">Certificar</button></form></div></div><script>var map=L.map('map').setView([19.43,-99.13],12); L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png').addTo(map); var m; map.on('click',function(e){ if(m)map.removeLayer(m); m=L.marker(e.latlng).addTo(map); document.getElementById('lt').value=e.latlng.lat; document.getElementById('lg').value=e.latlng.lng; fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${e.latlng.lat}&lon=${e.latlng.lng}`).then(r=>r.json()).then(d=>document.getElementById('dir').value=d.display_name); });</script>{% endblock %}""",
    'perfil.html': """{% extends "base.html" %}{% block content %}<div class="max-w-2xl mx-auto py-16 text-center uppercase italic font-black"><div class="w-24 h-24 bg-brand text-white text-4xl rounded-2xl flex items-center justify-center mx-auto mb-6 shadow-xl italic">{{ current_user.nombre[0] | upper }}</div><h2>{{ current_user.nombre }}</h2><p class="text-brand text-[8px] tracking-widest mt-2 uppercase italic">Nodo Verificado {{ current_user.tipo_sangre }}</p><div class="grid grid-cols-2 gap-4 text-left mt-10 italic"><div class="bg-white p-4 rounded-xl border"><p class="text-[6px] text-slate-300">WhatsApp</p><p class="text-[9px]">{{ current_user.telefono }}</p></div><div class="bg-white p-4 rounded-xl border"><p class="text-[6px] text-slate-300">Email</p><p class="text-[9px]">{{ current_user.email }}</p></div><div class="bg-white p-4 rounded-xl border col-span-2 text-center"><p class="text-[6px] text-slate-300 uppercase">Ubicación Operativa</p><p class="text-[9px]">{{ current_user.ubicacion }}</p></div></div><a href="{{ url_for('editar_perfil') }}" class="btn-medical px-6 py-2 text-[9px] mt-8 inline-block shadow-lg italic">Actualizar Datos</a></div>{% endblock %}""",
    'editar_perfil.html': """{% extends "base.html" %}{% block content %}<div class="max-w-md mx-auto py-16 px-4 uppercase font-black italic"><div class="bg-white p-10 rounded-3xl shadow-xl border italic"><h2>Actualizar Nodo</h2><form method="POST" class="mt-8 space-y-4 italic"><input name="n" value="{{ current_user.nombre }}" class="w-full p-4 border rounded-xl text-xs italic"><input name="t" value="{{ current_user.telefono }}" class="w-full p-4 border rounded-xl text-xs italic"><input name="u" value="{{ current_user.ubicacion }}" class="w-full p-4 border rounded-xl text-xs italic"><button class="w-full btn-medical py-4 text-sm mt-4 italic">Guardar</button></form></div></div>{% endblock %}""",
    'soporte.html': """{% extends "base.html" %}{% block content %}<div class="max-w-md mx-auto py-16 text-center uppercase font-black italic"><h2>Soporte Técnico</h2><form method="POST" class="mt-8 space-y-4 italic"><textarea name="m" placeholder="REPORTE..." required class="w-full p-4 border rounded-2xl text-[9px] h-32 outline-none shadow-inner italic uppercase"></textarea><button class="w-full btn-medical py-4 text-sm shadow-lg italic">Enviar</button></form></div>{% endblock %}""",
    'politicas.html': """{% extends "base.html" %}{% block content %}<div class="max-w-3xl mx-auto py-12 px-4 uppercase font-black italic"><h2>Privacidad Médica</h2><div class="bg-white p-8 rounded-3xl border text-[8px] leading-relaxed italic shadow-sm">LIFELINK ENCRIPTA SUS DATOS CONFORME A TECHPULSE STANDARDS. NO COMPARTIMOS INFORMACIÓN CON TERCEROS.</div></div>{% endblock %}""",
    'reglas.html': """{% extends "base.html" %}{% block content %}<div class="max-w-3xl mx-auto py-12 px-4 uppercase font-black italic"><h2>Reglas de la Red</h2><div class="bg-white p-8 rounded-3xl border text-[8px] leading-relaxed italic shadow-sm">VALIDACIÓN OBLIGATORIA: CADA RECURSO DEBE SER REAL. LA SANGRE NO SE VENDE, SE COORDINA ALTRUISTAMENTE.</div></div>{% endblock %}"""
})

# --- ASEGURAR TABLAS Y ADMIN ---
with app.app_context():
    db.create_all()
    if not User.query.filter_by(email='admin@lifelink.com').first():
        admin = User(nombre="ADMIN MAESTRO", email="admin@lifelink.com", telefono="0000000000", tipo_sangre="AB+", ubicacion="HQ NODO CENTRAL", password_hash=generate_password_hash("admin123"))
        db.session.add(admin); db.session.commit()

# ==========================================
# 3. RUTAS
# ==========================================
@login_manager.user_loader
def load_user(u_id): return User.query.get(int(u_id))

@app.route('/')
def index(): return render_template('home.html')

@app.route('/registro', methods=['GET', 'POST'])
def registro():
    if request.method == 'POST':
        if User.query.filter_by(email=request.form['email']).first(): flash("Correo ya registrado.")
        else:
            u = User(nombre=request.form['nombre'], email=request.form['email'], telefono=request.form['tel'], tipo_sangre=request.form['sangre'], ubicacion=request.form['ub'], password_hash=generate_password_hash(request.form['pass']))
            db.session.add(u); db.session.commit(); login_user(u); return redirect(url_for('dashboard'))
    return render_template('register.html')

@app.route('/login', methods=['GET', 'POST'])
def login():
    if request.method == 'POST':
        u = User.query.filter_by(email=request.form['email']).first()
        if u and check_password_hash(u.password_hash, request.form['password']): login_user(u); return redirect(url_for('dashboard'))
        flash("Acceso denegado.")
    return render_template('login.html')

@app.route('/logout')
def logout(): logout_user(); return redirect(url_for('index'))

@app.route('/buscar')
def buscar():
    res = Publicacion.query.filter(Publicacion.unidades > 0).all()
    return render_template('search.html', resultados=res)

@app.route('/dashboard')
@login_required
def dashboard():
    pubs = Publicacion.query.filter_by(id_proveedor=current_user.id).all()
    p_ids = [x.id_oferta_insumo for x in pubs]
    s_rec = Solicitud.query.filter(Solicitud.id_publicacion.in_(p_ids)).all() if p_ids else []
    s_env = Solicitud.query.filter_by(id_solicitante=current_user.id).all()
    stats, tickets = None, None
    if current_user.email == 'admin@lifelink.com':
        stats = {'total_usuarios': User.query.count(), 'total_publicaciones': Publicacion.query.count(), 'total_tickets': Ticket.query.count()}
        tickets = Ticket.query.order_by(Ticket.fecha.desc()).limit(5).all()
    return render_template('dashboard.html', publicaciones=pubs, solicitudes_recibidas=s_rec, solicitudes_enviadas=s_env, stats=stats, tickets=tickets)

@app.route('/publicar', methods=['GET', 'POST'])
@login_required
def publicar():
    if request.method == 'POST':
        img = request.files.get('imagen')
        img_url = "https://via.placeholder.com/400"
        if img: img_url = cloudinary.uploader.upload(img)['secure_url']
        p = Publicacion(id_proveedor=current_user.id, nombre=request.form['nombre'], categoria=request.form['cat'], tipo_publicacion=request.form['tp'], precio=float(request.form.get('precio', 0) or 0), unidades=int(request.form.get('stock', 1)), imagen_url=img_url, latitud=float(request.form.get('lt', 19.4)), longitud=float(request.form.get('lg', -99.1)), direccion_text=request.form.get('dir', ''))
        db.session.add(p); db.session.commit(); flash("Certificado."); return redirect(url_for('dashboard'))
    return render_template('publish.html')

@app.route('/confirmar_compra/<int:id>')
@login_required
def confirmar_compra(id): return render_template('checkout.html', pub=Publicacion.query.get_or_404(id))

@app.route('/procesar_transaccion/<int:id>', methods=['POST'])
@login_required
def procesar_transaccion(id):
    p = Publicacion.query.get_or_404(id)
    if p.unidades > 0:
        p.unidades -= 1
        s = Solicitud(id_solicitante=current_user.id, id_publicacion=id, metodo_pago=request.form.get('mp'))
        db.session.add(s); db.session.commit(); flash("Solicitado.")
    else: flash("Agotado.")
    return redirect(url_for('dashboard'))

@app.route('/chat/<int:id_solicitud>')
@login_required
def chat(id_solicitud):
    s = Solicitud.query.get_or_404(id_solicitud)
    hist = Mensaje.query.filter_by(id_solicitud=id_solicitud).order_by(Mensaje.fecha.asc()).all()
    return render_template('chat.html', solicitud=s, historial=hist)

@app.route('/editar_perfil', methods=['GET', 'POST'])
@login_required
def editar_perfil():
    if request.method == 'POST':
        current_user.nombre = request.form['n']; current_user.telefono = request.form['t']; current_user.ubicacion = request.form['u']
        db.session.commit(); flash("Nodo Actualizado."); return redirect(url_for('perfil'))
    return render_template('editar_perfil.html')

@app.route('/soporte', methods=['GET', 'POST'])
@login_required
def soporte():
    if request.method == 'POST':
        t = Ticket(id_usuario=current_user.id, mensaje=request.form['m']); db.session.add(t); db.session.commit(); flash("Reportado."); return redirect(url_for('dashboard'))
    return render_template('soporte.html')

@app.route('/politicas')
def politicas(): return render_template('politicas.html')

@app.route('/reglas')
def reglas(): return render_template('reglas.html')

@app.route('/perfil')
@login_required
def perfil(): return render_template('perfil.html')

# --- SOCKETIO CON PERSISTENCIA ---
socketio = SocketIO(app, cors_allowed_origins="*", async_mode='eventlet')
@socketio.on('join')
def on_join(d): join_room(d['room'])
@socketio.on('enviar_mensaje')
def handle_m(d):
    msg_db = Mensaje(id_solicitud=int(d['room']), id_emisor=current_user.id, nombre_emisor=current_user.nombre, contenido=d['msg'])
    db.session.add(msg_db); db.session.commit()
    emit('nuevo_mensaje', {'msg': d['msg'], 'user': current_user.nombre}, room=d['room'])

if __name__ == '__main__':
    socketio.run(app, debug=False)
