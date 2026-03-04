document.addEventListener('DOMContentLoaded', async () => {
    // Referencias a los elementos del DOM
    const nombreUsuario = document.getElementById('nombre-usuario');
    const tipoSangre = document.getElementById('tipo-sangre');
    const correoUsuario = document.getElementById('correo-usuario');
    const telUsuario = document.getElementById('tel-usuario');
    const listaMovimientos = document.getElementById('lista-movimientos');

    try {
        // 1. CARGAR DATOS PERSONALES DEL USUARIO (Requerimiento #80, #81)
        const resUser = await fetch('/api/auth/me');
        const user = await resUser.json();

        if (resUser.ok) {
            nombreUsuario.innerText = user.nombre.toUpperCase();
            // Muestra el grupo sanguíneo y factor Rh capturados en el registro [cite: 43]
            tipoSangre.innerText = user.tipo_sangre || 'S/N';
            correoUsuario.innerText = user.email.toLowerCase();
            // Muestra el contacto registrado según el requerimiento #42 [cite: 42]
            telUsuario.innerText = user.telefono || 'SIN TELÉFONO';
        } else {
            console.error("No se pudo obtener la sesión del usuario.");
        }

        // 2. CARGAR HISTORIAL DE MOVIMIENTOS (Requerimiento #58, #98)
        // Solo trae las solicitudes con estatus 'Finalizado' 
        const resMovs = await fetch('/api/publicaciones/mis-movimientos');
        const movimientos = await resMovs.json();

        // Limpiar el contenedor antes de inyectar datos reales
        listaMovimientos.innerHTML = '';

        if (movimientos.length > 0) {
            movimientos.forEach(mov => {
                const esRecibido = mov.rol === 'RECIBIDO';
                const div = document.createElement('div');
                div.className = "flex items-center justify-between p-5 bg-white rounded-2xl border border-slate-100 shadow-sm mb-4";
                
                div.innerHTML = `
                    <div>
                        <p class="text-[9px] ${esRecibido ? 'text-amber-600' : 'text-emerald-600'} font-black italic">
                            ${esRecibido ? '📥 INSUMO RECIBIDO' : '📤 DONACIÓN REALIZADA'}
                        </p>
                        <p class="text-[12px] font-black mt-1 text-sky-700">${mov.producto.toUpperCase()}</p>
                        <p class="text-[8px] text-slate-400 italic">REGISTRO: ${new Date(mov.fecha).toLocaleDateString()}</p>
                    </div>
                    <span class="text-[9px] ${esRecibido ? 'bg-amber-100 text-amber-600' : 'bg-emerald-500 text-white'} px-4 py-1 rounded-full font-bold shadow-sm">
                        ${mov.rol}
                    </span>
                `;
                listaMovimientos.appendChild(div);
            });
        } else {
            // Mensaje si no hay historial según el seguimiento de donación [cite: 56]
            listaMovimientos.innerHTML = `
                <div class="py-12 text-center">
                    <i class="fas fa-folder-open text-slate-200 text-3xl mb-3"></i>
                    <p class="text-[9px] text-slate-300 font-bold">AÚN NO TIENES MOVIMIENTOS REGISTRADOS EN LA RED</p>
                </div>
            `;
        }

    } catch (error) {
        console.error("Error crítico al conectar con el nodo de perfil:", error);
        listaMovimientos.innerHTML = `
            <p class="text-center text-red-400 text-[9px] py-10 font-bold uppercase">
                ERROR DE CONEXIÓN CON EL SERVIDOR
            </p>
        `;
    }
});