document.addEventListener('DOMContentLoaded', async () => {
    let usuarioActualId = null;
    const authSection = document.getElementById('auth-section');
    
    (async function() {
        try {
            // Dentro de tu bloque de sesión (/api/auth/me)
            const res = await fetch('/api/auth/me');
            if (res.ok) {
                const usuario = await res.json();
                // Guardamos tu ID forzándolo a número
                usuarioActualId = Number(usuario.id || usuario.id_usuario); 
                
                // Solo cargamos si estamos en la pantalla de chats
                if (window.location.pathname.includes('dashboard.html')) {
                    cargarChats(); 
                }
            }
        } catch (error) { console.log("Invitado"); }
    })();

    (async function() {
        try {
            // Usamos la ruta que me pasaste en tu código: /api/auth/me
            const res = await fetch('/api/auth/me');
            
            if (res.ok) {
                const usuario = await res.json();
                const authSection = document.getElementById('auth-section');
                
                if (authSection) {
                    // Si el servidor responde con tus datos, borramos los botones
                    authSection.innerHTML = `
                        <div class="flex items-center gap-6">
                            <a href="/buscar.html" class="text-[10px] font-bold text-slate-500 hover:text-sky-500 uppercase italic transition-colors">Explorar Red</a>
                            <a href="/perfil.html" class="text-[10px] font-bold text-slate-500 hover:text-sky-500 uppercase italic transition-colors">Mi Perfil</a>
                            <button id="btn-logout" class="text-[10px] font-bold text-red-400 hover:text-red-600 uppercase italic border-l pl-6 border-slate-100 transition-colors">
                                SALIR
                            </button>
                        </div>
                    `;

                    // Activamos el botón de salir que acabamos de crear
                    document.getElementById('btn-logout').onclick = async () => {
                        const logoutRes = await fetch('/api/auth/logout', { method: 'POST' });
                        if (logoutRes.ok) window.location.href = '/index.html';
                    };
                }
            }
        } catch (error) {
            console.log("No hay sesión iniciada.");
        }
    })();

    // ==========================================
    // 1. LÓGICA DE REGISTRO
    // ==========================================
    const formRegistro = document.getElementById('form-registro');
    const mensajeErrorReg = document.getElementById('mensaje-error');
    
    if (formRegistro) {
        formRegistro.addEventListener('submit', async (e) => {
            e.preventDefault();
            const formData = new FormData(formRegistro);
            const datosUsuario = Object.fromEntries(formData.entries());

            try {
                const respuesta = await fetch('/api/auth/registro', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(datosUsuario)
                });
                const resultado = await respuesta.json();
                if (respuesta.ok) {
                    window.location.href = resultado.redirect;
                } else {
                    mensajeErrorReg.textContent = resultado.error;
                    mensajeErrorReg.classList.remove('hidden');
                }
            } catch (error) {
                console.error("Error al registrar:", error);
                mensajeErrorReg.textContent = "Error de conexión con el servidor.";
                mensajeErrorReg.classList.remove('hidden');
            }
        });
    }

    // ==========================================
    // 2. LÓGICA DE LOGIN
    // ==========================================
    const formLogin = document.getElementById('form-login');
    const mensajeErrorLogin = document.getElementById('error-login');

    if (formLogin) {
        formLogin.addEventListener('submit', async (e) => {
            e.preventDefault();
            const formData = new FormData(formLogin);
            const datosLogin = Object.fromEntries(formData.entries());

            try {
                const respuesta = await fetch('/api/auth/login', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(datosLogin)
                });
                const resultado = await respuesta.json();
                if (respuesta.ok) {
                    window.location.href = resultado.redirect;
                } else {
                    mensajeErrorLogin.textContent = resultado.error;
                    mensajeErrorLogin.classList.remove('hidden');
                }
            } catch (error) {
                console.error("Error al entrar:", error);
                mensajeErrorLogin.textContent = "Error de conexión con el servidor.";
                mensajeErrorLogin.classList.remove('hidden');
            }
        });
    }

    // ==========================================
    // 3. LÓGICA DE PUBLICAR INSUMO
    // ==========================================
    const formPublicar = document.getElementById('form-publicar');
    if (formPublicar) {
        formPublicar.addEventListener('submit', async (e) => {
            e.preventDefault();
            const formData = new FormData(formPublicar);
            try {
                const respuesta = await fetch('/api/publicaciones/crear', {
                    method: 'POST',
                    body: formData 
                });
                const resultado = await respuesta.json();
                if (respuesta.ok) {
                    window.location.href = resultado.redirect;
                } else {
                    alert("Error: " + resultado.error);
                }
            } catch (error) {
                console.error("Error al publicar:", error);
            }
        });
    }

    // ==========================================
    // 4. CARGAR CHATS (DASHBOARD)
    // ==========================================
    function cargarChats() {
    const listaChats = document.getElementById('lista-chats');
    if (!listaChats) return;

    fetch('/api/publicaciones/mis-chats')
        .then(res => res.json())
        .then(chats => {
            listaChats.innerHTML = '';
            // Si el servidor manda un error o está vacío
            if (!Array.isArray(chats) || chats.length === 0) {
                listaChats.innerHTML = '<p class="text-[9px] text-slate-300 italic">No hay chats activos.</p>';
                return;
            }

            chats.forEach(chat => {
                const item = document.createElement('div');
                item.className = "p-4 bg-slate-50 rounded-2xl border-l-4 border-emerald-400 mb-3 flex justify-between items-center shadow-sm";
                
                // Forzamos Number para evitar el error de "2" vs 2
                const esSolicitante = Number(chat.id_solicitante) === Number(usuarioActualId);

                item.innerHTML = `
                    <div class="flex items-center gap-2">
                        ${esSolicitante && chat.estatus !== 'Finalizado' 
                            ? `<button onclick="finalizarSolicitud(${chat.id_solicitud})" class="bg-emerald-500 text-white text-[8px] font-black px-3 py-2 rounded-xl italic">MARCAR RECIBIDO</button>`
                            : `<span class="text-[8px] font-bold text-slate-300 uppercase italic">${chat.estatus}</span>`
                        }
                    </div>
                `;
                
                console.log(`Debug: Yo soy ${usuarioActualId}, el solicitante es ${chat.id_solicitante}. ¿Iguales?: ${esSolicitante}`);
                
                item.innerHTML = `
                    <div class="cursor-pointer flex-1" onclick="window.location.href='/chat.html?id=${chat.id_solicitud}'">
                        <p class="text-[10px] text-sky-600 font-black">${chat.producto.toUpperCase()}</p>
                        <p class="text-[9px] text-slate-500 font-bold">CON: ${chat.contacto}</p>
                    </div>
                    <div class="flex items-center gap-2">
                        ${esSolicitante && chat.estatus !== 'Finalizado' 
                            ? `<button onclick="finalizarSolicitud(${chat.id_solicitud})" class="bg-emerald-500 text-white text-[8px] font-black px-3 py-2 rounded-xl italic">MARCAR RECIBIDO</button>`
                            : `<span class="text-[8px] font-bold text-slate-300 uppercase italic">${chat.estatus}</span>`
                        }
                    </div>
                `;
                listaChats.appendChild(item);
            });
        })
        .catch(err => console.error("Error cargando chats:", err));
}

    // ==========================================
    // 5. NAVEGACIÓN Y CIERRE DE SESIÓN
    // ==========================================
// Asegúrate de que esto esté al FINAL de tu archivo main.js
const btnLogout = document.getElementById('btn-logout');

if (btnLogout) {
    btnLogout.addEventListener('click', async (e) => {
        e.preventDefault();
        
        if (confirm("¿Deseas cerrar tu sesión segura en LifeLink?")) {
            try {
                const res = await fetch('/api/auth/logout', { 
                    method: 'POST' 
                });

                if (res.ok) {
                    window.location.href = '/login.html';
                } else {
                    alert("Error en el servidor al cerrar sesión.");
                }
            } catch (err) {
                console.error("Falla de red:", err);
            }
        }
    });
}

// Verificar estado de la sesión al cargar cualquier página
async function revisarAcceso() {
    const path = window.location.pathname;
    const paginasPublicas = ['/login.html', '/registro.html', '/index.html', '/'];
    
    try {
        const res = await fetch('/api/auth/me'); // Endpoint que devuelve datos del usuario logueado
        const sesionActiva = res.ok;

        if (sesionActiva && paginasPublicas.includes(path)) {
            // Si tiene sesión y está en el login/index, mandarlo adentro
            window.location.href = '/dashboard.html';
        } else if (!sesionActiva && !paginasPublicas.includes(path)) {
            // Si NO tiene sesión y quiere entrar a buscar/perfil, mandarlo a login
            window.location.href = '/login.html';
        }
    } catch (err) {
        console.error("Error al verificar sesión:", err);
    }
}
revisarAcceso();

renderizarPaginaDinamica();

// Llama a la función al cargar la página
checkSessionAndTransform();

// Ejecutamos la función en cuanto carga la página
gestionarBotonesSesion();

// Ejecutar la función en cuanto el DOM esté listo
document.addEventListener('DOMContentLoaded', validarSesionNav);

function vincularLogout() {
    const btn = document.getElementById('btn-logout');
    if (btn) {
        btn.addEventListener('click', async (e) => {
            e.preventDefault();
            if (confirm("¿Deseas cerrar tu sesión segura en LifeLink?")) {
                const res = await fetch('/api/auth/logout', { method: 'POST' });
                if (res.ok) window.location.href = '/login.html';
            }
        });
    }
}

// Supongamos que 'id_usuario_logueado' lo obtienes de /api/auth/me
function crearTarjetaInsumo(publicacion, id_usuario_logueado) {
    const esMia = publicacion.id_usuario === id_usuario_logueado;

    return `
        <div class="card...">
            <h3>${publicacion.titulo}</h3>
            ${esMia 
                ? `<span class="text-[9px] font-bold text-amber-500 italic uppercase">Tu publicación</span>`
                : `<button onclick="solicitar(${publicacion.id})" class="bg-sky-500...">SOLICITAR</button>`
            }
        </div>
    `;
}

// Función para enviar la solicitud al servidor
async function procesarSolicitud(idPub, idDueno) {
    const btn = document.getElementById(`btn-solicitar-${idPub}`);
    
    try {
        const res = await fetch('/api/auth/solicitar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id_publicacion: idPub, id_dueno: idDueno })
        });

        const data = await res.json();

        if (res.ok) {
            // ÉXITO: Cambiamos el botón a verde y lo bloqueamos
            btn.disabled = true;
            btn.innerHTML = '✓ ENVIADA';
            btn.className = "bg-emerald-500 text-white px-4 py-2 rounded-xl font-black text-[10px] italic cursor-not-allowed";
        } else {
            // ERROR: Aquí es donde atrapamos el "Duplicate Entry" o "No puedes pedir lo tuyo"
            alert(data.error); // Te saldrá el mensaje: "Ya enviaste una solicitud"
            
            // Opcional: Bloqueamos el botón de todos modos porque ya sabemos que existe
            btn.disabled = true;
            btn.innerHTML = 'YA SOLICITADO';
            btn.className = "bg-slate-400 text-white px-4 py-2 rounded-xl font-black text-[10px] italic cursor-not-allowed";
        }
    } catch (err) {
        console.error("Fallo de red:", err);
    }
}

// En tu archivo JS de la página de búsqueda
async function realizarSolicitud(idPub, idDueno) {
    const respuesta = await fetch('/api/auth/solicitar', { // Ajusta la ruta a tu API
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
            id_publicacion: idPub, 
            id_dueno: idDueno // Pasamos el ID del dueño aquí
        })
    });

    const datos = await respuesta.json();
    
    if (respuesta.ok) {
        alert("¡Solicitud enviada!");
        location.reload(); // Recargamos para que el botón cambie de estado
    } else {
        alert(datos.error); // Aquí te saldrá el mensaje de "No puedes solicitar lo tuyo"
    }
}

async function solicitarInsumo(idPublicacion) {
    const res = await fetch('/api/auth/solicitar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id_publicacion: idPublicacion }) // Solo mandamos el ID de la publicación
    });

    const data = await res.json();
    if (res.ok) {
        alert("Solicitud enviada.");
        location.reload(); 
    } else {
        alert(data.error); // AQUÍ ES DONDE TE SALDRÁ: "No puedes solicitar tu propio insumo"
    }
}

async function solicitar(id) {
    const res = await fetch('/api/auth/solicitar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id_publicacion: id })
    });

    const data = await res.json();

    if (!res.ok) {
        // AQUÍ ES DONDE SE DETIENE
        return alert("⚠️ " + data.error); 
    }

    alert("✅ " + data.mensaje);
    location.reload();
}

// Ejemplo de lógica en tu renderizado de chats
function renderizarChat(chat, miId) {
    const esSolicitante = chat.id_solicitante === miId;

    return `
        <div class="chat-card">
            <p>${chat.producto}</p>
            ${esSolicitante && chat.estatus !== 'Finalizado' 
                ? `<button onclick="finalizar(${chat.id_solicitud})" class="bg-emerald-500...">MARCAR COMO RECIBIDO</button>` 
                : `<span class="text-slate-400">Esperando recepción...</span>`
            }
        </div>
    `;
}

// Línea 240 aproximadamente
window.finalizarSolicitud = async (id) => {
    if (!confirm("¿Confirmas que has recibido el insumo médico?")) return;
    
    try {
        const res = await fetch(`/api/publicaciones/finalizar-solicitud/${id}`, { 
            method: 'PUT' 
        });
        
        if (res.ok) { 
            alert("¡Entrega confirmada con éxito!"); 
            location.reload(); 
        } else { 
            const err = await res.json(); 
            alert("Error: " + err.error); 
        }
    } catch (error) {
        console.error("Falla en la red:", error);
    }
};

});