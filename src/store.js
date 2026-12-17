/* Almacenamiento. Tres modos, con la misma interfaz para la página:
   - servidor:   API propia (despliegue en Vercel): Postgres e identidad de Clerk; el servidor valida y registra el historial.
   - compartido: base compartida del entorno de artefactos de Claude (capacidad db), un documento por registro.
   - local:      navegador (localStorage), sin base compartida.
   Depende de globalThis.Reglas. */
(function (g) {
  'use strict';
  const R = g.Reglas;
  const COLS = [...R.COLS, 'historial'];
  const PREF = 'seguimientoID:v3:';
  const SYNC_MS = 20000;
  const uid = p => (p || 'x') + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const sinMeta = o => { const r = { ...o }; delete r.id; R.META.forEach(k => delete r[k]); return r; };

  const Store = {
    mode: 'conectando',      // conectando | servidor | compartido | local
    demo: false,             // datos de demostración embebidos (solo modo local)
    cargado: false,          // todas las colecciones respondieron al menos una vez
    sinRespuesta: false,     // venció el plazo de carga
    puedeEscribir: true,
    yo: '', yoNombre: '',
    db: null, user: null, api: null, token: null, etag: '',
    data: Object.fromEntries(COLS.map(c => [c, []])),
    _listos: new Set(), _onChange: () => {}, _nombres: {},

    async init({ claude, demo, onChange, servidor }) {
      this._onChange = onChange || (() => {});
      if (servidor && servidor.api) return this._initServidor(servidor);
      let db = null;
      try { if (claude && typeof claude.use === 'function') db = await Promise.race([claude.use('db'), new Promise(r => setTimeout(() => r(null), 10000))]); } catch (e) { db = null; }
      if (db) {
        this.db = db; this.mode = 'compartido';
        try { this.user = await claude.use('user'); } catch (e) { this.user = null; }
        if (this.user) {
          try { this.yo = (await this.user.id()) || ''; } catch (e) { this.yo = ''; }
          try { const c = await this.user.can('data.write'); if (c === false) this.puedeEscribir = false; } catch (e) { /* sin dato: se decide al escribir */ }
        }
        const timer = setTimeout(() => { if (!this.cargado) { this.sinRespuesta = true; this._onChange(); } }, 10000);
        COLS.forEach(c => db.collection(c).onSnapshot(snap => {
          this.data[c] = snap.docs.map(d => ({ id: d.id, ...d.data() }));
          this._listos.add(c);
          if (this._listos.size === COLS.length && !this.cargado) { this.cargado = true; this.sinRespuesta = false; clearTimeout(timer); }
          this._onChange();
        }, err => { this.error = 'No fue posible leer «' + c + '»: ' + ((err && err.message) || 'error'); this._onChange(); }));
      } else {
        this.mode = 'local';
        let hay = false;
        COLS.forEach(c => { try { const raw = localStorage.getItem(PREF + c); if (raw) { this.data[c] = JSON.parse(raw); hay = true; } } catch (e) { this.data[c] = []; } });
        if (!hay && demo) { R.COLS.forEach(c => { this.data[c] = (demo[c] || []).map(x => ({ ...x })); }); this.demo = true; }
        this.cargado = true;
      }
      this._onChange();
    },

    /* ---------- Modo servidor ---------- */
    async _initServidor({ api, token }) {
      this.mode = 'servidor'; this.api = api.replace(/\/$/, ''); this.token = token;
      const timer = setTimeout(() => { if (!this.cargado) { this.sinRespuesta = true; this._onChange(); } }, 10000);
      const s = await this._api('GET', '/sesion');
      if (!s.ok) { clearTimeout(timer); this.error = s.motivo; this.puedeEscribir = false; this._onChange(); return; }
      this.yo = s.cuerpo.usuario.id; this.yoNombre = s.cuerpo.usuario.nombre || '';
      this._nombres[this.yo] = this.yoNombre; this.puedeEscribir = !!s.cuerpo.puedeEscribir;
      await this.sincronizar();
      clearTimeout(timer);
      setInterval(() => { if (!document.hidden) this.sincronizar(); }, SYNC_MS);
      document.addEventListener('visibilitychange', () => { if (!document.hidden) this.sincronizar(); });
      this._onChange();
    },
    async _api(metodo, ruta, cuerpo, cabeceras) {
      let tk = '';
      try { tk = (await this.token()) || ''; } catch (e) { tk = ''; }
      let res;
      try {
        res = await fetch(this.api + ruta, { method: metodo, headers: { 'Content-Type': 'application/json', ...(tk ? { Authorization: 'Bearer ' + tk } : {}), ...(cabeceras || {}) }, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo), cache: 'no-store' });
      } catch (e) { return { ok: false, estado: 0, motivo: 'Sin conexión con el servidor.' }; }
      if (res.status === 304) return { ok: true, estado: 304 };
      let j = null; try { j = await res.json(); } catch (e) { j = null; }
      if (res.ok) return { ok: true, estado: res.status, cuerpo: j, etag: res.headers.get('ETag') || '' };
      const motivo = (j && j.motivo) || (res.status === 401 ? 'La sesión expiró. Vuelve a ingresar.' : res.status === 403 ? 'Tu cuenta no tiene acceso a esta acción.' : 'Error del servidor (' + res.status + ').');
      return { ok: false, estado: res.status, motivo, conflicto: !!(j && j.conflicto) };
    },
    async sincronizar() {
      if (this.mode !== 'servidor') return;
      const r = await this._api('GET', '/datos', undefined, this.etag ? { 'If-None-Match': this.etag } : {});
      if (!r.ok) { this.error = r.motivo; this._onChange(); return; }
      this.error = '';
      if (r.estado === 304) return;
      this.etag = r.etag;
      COLS.forEach(c => { this.data[c] = (r.cuerpo.colecciones && r.cuerpo.colecciones[c]) || []; });
      this.cargado = true; this.sinRespuesta = false;
      this._onChange();
    },
    _aplicar(col, reg) { this.data[col] = this.list(col).filter(x => x.id !== reg.id).concat([reg]); },

    /* ---------- Lectura ---------- */
    list(c) { return this.data[c] || []; },
    get(c, id) { return this.list(c).find(x => x.id === id); },
    existe(c, id) { return !!this.get(c, id); },
    referencias(id) { const m = R.bloqueoEliminacion('proyectos', id, this.data); return m ? 1 : 0; },

    /* ---------- Escritura ---------- */
    _persist(c) { try { localStorage.setItem(PREF + c, JSON.stringify(this.data[c])); } catch (e) { /* almacenamiento lleno o bloqueado */ } },
    _puede() {
      if (!this.cargado) return 'Los datos aún no terminan de cargar; espera antes de editar.';
      if (!this.puedeEscribir) return 'Tu acceso a esta herramienta es de solo lectura.';
      return null;
    },
    async _set(c, id, rec) {
      if (this.mode === 'compartido') { await this.db.collection(c).doc(id).set(rec); return; }
      const arr = this.list(c).filter(x => x.id !== id); arr.push({ id, ...rec }); this.data[c] = arr; this._persist(c);
    },
    async _del(c, id) {
      if (this.mode === 'compartido') { await this.db.collection(c).doc(id).delete(); return; }
      this.data[c] = this.list(c).filter(x => x.id !== id); this._persist(c);
    },
    async _log(col, doc, accion, resumen) {
      try { await this._set('historial', uid('h'), { t: new Date().toISOString(), autorId: this.yo, col, doc, accion, resumen: String(resumen).slice(0, 300) }); } catch (e) { /* el historial no bloquea el cambio */ }
    },
    /* Guarda un registro. base: valor de «actualizado» al abrir el formulario (control de edición concurrente).
       Devuelve {ok} o {ok:false, motivo}. En modo servidor, el control se repite de forma atómica en la base. */
    async save(col, id, obj, base) {
      const no = this._puede(); if (no) return { ok: false, motivo: no };
      const cur = this.get(col, id);
      const CONFLICTO = 'Otra persona modificó este registro mientras lo editabas. Cierra el formulario y vuelve a abrirlo para ver la versión actual.';
      if (base !== undefined && cur && (cur.actualizado || '') !== (base || '')) return { ok: false, motivo: CONFLICTO, conflicto: true };
      let rec = sinMeta(obj);
      if (col === 'tareas') { const d = new Date(); rec = R.sellarTarea(cur || null, rec, `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`); }
      const E = R.erroresRegistro(col, { ...rec, id }, (c, x) => this.existe(c, x));
      if (E.length) return { ok: false, motivo: E[0] };
      if (this.mode === 'servidor') {
        const b = base !== undefined ? (base || '') : (cur ? (cur.actualizado || '') : undefined);
        const r = await this._api('PUT', `/registros/${col}/${encodeURIComponent(id)}`, { data: rec, base: b });
        if (!r.ok) return { ok: false, motivo: r.conflicto ? CONFLICTO : r.motivo, conflicto: r.conflicto };
        this._aplicar(col, r.cuerpo.registro); this._onChange(); this.sincronizar();
        return { ok: true };
      }
      rec.actualizado = new Date().toISOString(); rec.autorId = this.yo;
      try { await this._set(col, id, rec); } catch (e) { return { ok: false, motivo: 'No se guardó el cambio: ' + ((e && e.message) || 'error') }; }
      await this._log(col, id, cur ? 'editar' : 'crear', R.resumenCambio(cur, rec));
      this._onChange();
      return { ok: true };
    },
    async patch(col, id, campos) { const cur = this.get(col, id); if (!cur) return { ok: false, motivo: 'Registro inexistente' }; return this.save(col, id, { ...cur, ...campos }, cur.actualizado || ''); },
    async remove(col, id) {
      const no = this._puede(); if (no) return { ok: false, motivo: no };
      const bloqueo = R.bloqueoEliminacion(col, id, this.data); if (bloqueo) return { ok: false, motivo: bloqueo };
      if (this.mode === 'servidor') {
        const r = await this._api('DELETE', `/registros/${col}/${encodeURIComponent(id)}`);
        if (!r.ok) return { ok: false, motivo: r.motivo };
        this.data[col] = this.list(col).filter(x => x.id !== id); this._onChange(); this.sincronizar();
        return { ok: true };
      }
      try { await this._del(col, id); } catch (e) { return { ok: false, motivo: 'No se eliminó: ' + ((e && e.message) || 'error') }; }
      await this._log(col, id, 'eliminar', 'Registro eliminado');
      this._onChange();
      return { ok: true };
    },
    /* Importa un conjunto validado. Inserta o reemplaza por id; no borra lo que no viene. */
    async importar(D, progreso) {
      const no = this._puede(); if (no) return { ok: false, motivo: no };
      const { errores } = R.validarConjunto(D, null);
      if (errores.length) return { ok: false, motivo: `${errores.length} errores. Primero: ${errores[0]}` };
      if (this.mode === 'servidor') {
        const datos = Object.fromEntries(R.COLS.map(c => [c, (D[c] || []).map(r => ({ ...sinMeta(r), id: r.id }))]));
        const r = await this._api('POST', '/importar', { datos });
        if (!r.ok) return { ok: false, motivo: r.motivo };
        this.demo = false; this.etag = ''; await this.sincronizar();
        return { ok: true, n: r.cuerpo.n };
      }
      const t = new Date().toISOString(); let n = 0; const total = R.COLS.reduce((s, c) => s + (D[c] || []).length, 0);
      for (const c of R.COLS) for (const r of (D[c] || [])) {
        const rec = sinMeta(r); rec.actualizado = t; rec.autorId = this.yo;
        try { await this._set(c, r.id, rec); } catch (e) { return { ok: false, motivo: `Se detuvo tras ${n} registros: ${(e && e.message) || 'error'}` }; }
        n++; if (progreso && n % 10 === 0) progreso(n, total);
      }
      this.demo = false;
      await this._log('*', '*', 'importar', `${n} registros importados`);
      this._onChange();
      return { ok: true, n };
    },
    exportar() { return { version: 3, exportado: new Date().toISOString(), ...Object.fromEntries(COLS.map(c => [c, this.list(c)])) }; },
    vacio() { return this.cargado && R.COLS.every(c => !this.list(c).length); },
    /* Nombres de autoría: solo ids se guardan; los nombres se resuelven al mostrar. */
    async nombres(ids) {
      const faltan = [...new Set(ids.filter(x => x && !(x in this._nombres)))];
      if (faltan.length && this.mode === 'servidor') {
        faltan.forEach(i => { this._nombres[i] = ''; });
        const r = await this._api('POST', '/perfiles', { ids: faltan });
        if (r.ok && r.cuerpo) faltan.forEach(i => { this._nombres[i] = (r.cuerpo[i] && r.cuerpo[i].name) || ''; });
      } else if (faltan.length && this.user && this.user.profiles) {
        try { const ps = await this.user.profiles(faltan); faltan.forEach(i => { this._nombres[i] = (ps && ps[i] && ps[i].name) || ''; }); } catch (e) { faltan.forEach(i => { this._nombres[i] = ''; }); }
      }
      return Object.fromEntries(ids.map(i => [i, this._nombres[i] || '']));
    },
    uid
  };
  g.Store = Store;
})(globalThis);
