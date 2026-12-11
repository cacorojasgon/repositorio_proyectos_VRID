/* Almacenamiento: base compartida del entorno de artefactos (capacidad db, un documento por registro)
   o, si no está disponible, el navegador (localStorage). Depende de globalThis.Reglas. */
(function (g) {
  'use strict';
  const R = g.Reglas;
  const COLS = [...R.COLS, 'historial'];
  const PREF = 'seguimientoID:v3:';
  const uid = p => (p || 'x') + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  const Store = {
    mode: 'conectando',      // conectando | compartido | local
    demo: false,             // datos de demostración embebidos (solo modo local)
    cargado: false,          // todas las colecciones respondieron al menos una vez
    sinRespuesta: false,     // venció el plazo de carga
    puedeEscribir: true,
    yo: '',
    db: null, user: null,
    data: Object.fromEntries(COLS.map(c => [c, []])),
    _listos: new Set(), _onChange: () => {}, _nombres: {},

    async init({ claude, demo, onChange }) {
      this._onChange = onChange || (() => {});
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
    list(c) { return this.data[c] || []; },
    get(c, id) { return this.list(c).find(x => x.id === id); },
    existe(c, id) { return !!this.get(c, id); },
    referencias(id) {
      return ['tareas', 'obligaciones', 'alertas', 'riesgos', 'bitacora'].reduce((n, c) => n + this.list(c).filter(x => x.proyecto === id).length, 0) +
        this.list('proyectos').filter(p => p.antecedente === id).length;
    },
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
       Devuelve {ok} o {ok:false, motivo}. */
    async save(col, id, obj, base) {
      const no = this._puede(); if (no) return { ok: false, motivo: no };
      const cur = this.get(col, id);
      if (base !== undefined && cur && (cur.actualizado || '') !== (base || '')) return { ok: false, motivo: 'Otra persona modificó este registro mientras lo editabas. Cierra el formulario y vuelve a abrirlo para ver la versión actual.', conflicto: true };
      const rec = { ...obj }; delete rec.id;
      const E = R.erroresRegistro(col, { ...rec, id }, (c, x) => this.existe(c, x));
      if (E.length) return { ok: false, motivo: E[0] };
      rec.actualizado = new Date().toISOString(); rec.autorId = this.yo;
      try { await this._set(col, id, rec); } catch (e) { return { ok: false, motivo: 'No se guardó el cambio: ' + ((e && e.message) || 'error') }; }
      const cambios = cur ? Object.keys(rec).filter(k => !R.META.includes(k) && JSON.stringify(rec[k]) !== JSON.stringify(cur[k])) : [];
      await this._log(col, id, cur ? 'editar' : 'crear', cur ? (cambios.length ? 'Campos: ' + cambios.join(', ') : 'Sin cambios de contenido') : 'Registro creado');
      this._onChange();
      return { ok: true };
    },
    async patch(col, id, campos) { const cur = this.get(col, id); if (!cur) return { ok: false, motivo: 'Registro inexistente' }; return this.save(col, id, { ...cur, ...campos }, cur.actualizado); },
    async remove(col, id) {
      const no = this._puede(); if (no) return { ok: false, motivo: no };
      if (col === 'proyectos') { const n = this.referencias(id); if (n) return { ok: false, motivo: `Tiene ${n} registros asociados (tareas, obligaciones, bitácora o repostulaciones). Elimínalos o reasígnalos primero.` }; }
      if (col === 'convocatorias' && this.list('proyectos').some(p => p.conv === id)) return { ok: false, motivo: 'La convocatoria tiene postulaciones asociadas.' };
      if (col === 'sesiones' && this.list('tareas').some(t => t.sesion === id)) return { ok: false, motivo: 'La sesión tiene compromisos asociados.' };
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
      const t = new Date().toISOString(); let n = 0; const total = R.COLS.reduce((s, c) => s + (D[c] || []).length, 0);
      for (const c of R.COLS) for (const r of (D[c] || [])) {
        const rec = { ...r }; delete rec.id; rec.actualizado = t; rec.autorId = this.yo;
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
      if (faltan.length && this.user && this.user.profiles) {
        try { const ps = await this.user.profiles(faltan); faltan.forEach(i => { this._nombres[i] = (ps && ps[i] && ps[i].name) || ''; }); } catch (e) { faltan.forEach(i => { this._nombres[i] = ''; }); }
      }
      return Object.fromEntries(ids.map(i => [i, this._nombres[i] || '']));
    },
    uid
  };
  g.Store = Store;
})(globalThis);
