document.addEventListener('DOMContentLoaded', () => {
    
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
    const listaChats = document.getElementById('lista-chats');
    if (listaChats) {
        fetch('/api/publicaciones/mis-chats')
            .then(res => res.json())
            .then(chats => {
                listaChats.innerHTML = '';
                if (chats.length === 0) {
                    listaChats.innerHTML = '<p class="text-[9px] text-slate-300">No hay chats activos aún.</p>';
                    return;
                }
                chats.forEach(chat => {
                    const item = document.createElement('a');
                    item.href = `/chat.html?id=${chat.id_solicitud}`;
                    item.className = "block p-4 bg-slate-50 rounded-2xl hover:bg-sky-50 transition-all border-l-4 border-emerald-400 mb-2";
                    item.innerHTML = `
                        <div class="flex justify-between items-center">
                            <div>
                                <p class="text-[10px] text-sky-600 font-black">${chat.producto.toUpperCase()}</p>
                                <p class="text-[9px] text-slate-500">CON: ${chat.contacto}</p>
                            </div>
                            <i class="fas fa-chevron-right text-slate-300 text-[10px]"></i>
                        </div>
                    `;
                    listaChats.appendChild(item);
                });
            });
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
});