/* Loaded only into the trusted top-level document by the signed Android shell. */
(function () {
  'use strict';
  if (window !== window.top) return;
  var handshake = '__MAGGYK_HANDSHAKE__';
  var channel, sequence = 0, pending = new Map(), maxBytes = 8 * 1024 * 1024;
  function fail(message, name) { var e = new Error(message); e.name = name || 'Error'; return e; }
  function request(action, data) {
    return new Promise(function (resolve, reject) {
      if (!channel) { reject(fail('Guardar y compartir todavía se está preparando.')); return; }
      var id = String(++sequence), packet = Object.assign({id: id, action: action}, data || {});
      pending.set(id, {resolve: resolve, reject: reject});
      try { channel.postMessage(JSON.stringify(packet)); } catch (e) { pending.delete(id); reject(e); }
    });
  }
  function fileData(source, name) {
    return Promise.resolve().then(function () {
      if (typeof source === 'string') {
        if (/^data:(image\/png|application\/pdf);base64,/.test(source)) {
          if (source.length > maxBytes * 4 / 3 + 1024) throw fail('El archivo es demasiado grande.');
          return {data: source, mime: source.slice(5, source.indexOf(';')), name: name || 'MAGGYK'};
        }
        if (!source.startsWith('blob:' + location.origin + '/')) throw fail('Este archivo no se puede guardar desde la aplicación.');
        return fetch(source).then(function (response) { return response.blob(); }).then(function (blob) { return fileData(blob, name); });
      }
      if (!(source instanceof Blob) || !['image/png', 'application/pdf'].includes(source.type) || source.size > maxBytes) throw fail('Solo se pueden guardar archivos PNG o PDF de hasta 8 MB.');
      return new Promise(function (resolve, reject) {
        var reader = new FileReader();
        reader.onload = function () { resolve({data: reader.result, mime: source.type, name: name || source.name || 'MAGGYK'}); };
        reader.onerror = function () { reject(fail('No se pudo leer el archivo.')); };
        reader.readAsDataURL(source);
      });
    });
  }
  function canShare(data) {
    if (!data || (!data.text && !data.url && !(data.files && data.files.length))) return false;
    return !data.files || data.files.length === 0 || (data.files.length === 1 && data.files[0] instanceof Blob && ['image/png','application/pdf'].includes(data.files[0].type) && data.files[0].size <= maxBytes);
  }
  function share(data) {
    if (!canShare(data)) return Promise.reject(fail('El archivo no se puede compartir.'));
    var base = {title: String(data.title || ''), text: String(data.text || ''), url: String(data.url || '')};
    return (data.files && data.files.length ? fileData(data.files[0], data.files[0].name) : Promise.resolve({}))
      .then(function (file) { return request('share',Object.assign(base,file)); });
  }
  function shareApp(options) {
    options = options === undefined ? {} : options;
    if (!options || typeof options !== 'object' || Array.isArray(options) || Object.keys(options).some(function (key) { return key !== 'puesto'; }))
      return Promise.reject(fail('Solo se puede elegir el puesto del empleado.'));
    if (options.puesto !== undefined && !['puerta','ropero'].includes(options.puesto))
      return Promise.reject(fail('Elige puerta o ropero.'));
    return request('shareApp', options.puesto === undefined ? {} : {puesto:options.puesto});
  }
  function saveFile(source, name) { return fileData(source,name).then(function (file) { return request('save',file); }); }
  function showError(e) {
    if (e.name === 'AbortError') return;
    window.alert(e.message);
  }
  function download(anchor) {
    if (!(anchor instanceof HTMLAnchorElement) || !anchor.hasAttribute('download')) return false;
    var url = anchor.href;
    if (!(url.startsWith('data:') || url.startsWith('blob:'))) return false;
    window.MaggykAndroid.saveFile(url,anchor.download || 'MAGGYK').catch(showError); return true;
  }
  function connect(event) {
    if (event.data !== handshake || !event.ports || event.ports.length !== 1) return;
    window.removeEventListener('message', connect); channel = event.ports[0];
    channel.onmessage = function (message) {
      try {
        var response = JSON.parse(message.data), waiter = pending.get(response.id);
        if (!waiter) return; pending.delete(response.id);
        if (response.ok) waiter.resolve(); else waiter.reject(fail(response.error, response.name));
      } catch (_) {}
    };
    channel.start();
    window.MaggykAndroid = Object.freeze({version:'20.0',saveFile:saveFile,share:share,shareApp:shareApp,canShare:canShare,print:function () { return request('print'); }});
    if (!window.__maggykDownloadHook) {
      var click = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () { if (!download(this)) return click.call(this); };
      document.addEventListener('click',function (event) {
        var anchor = event.target && event.target.closest ? event.target.closest('a[download]') : null;
        if (anchor && download(anchor)) { event.preventDefault(); event.stopImmediatePropagation(); }
      },true);
      window.__maggykDownloadHook = true;
    }
    try { Object.defineProperty(navigator,'share',{configurable:true,value:share}); Object.defineProperty(navigator,'canShare',{configurable:true,value:canShare}); } catch (_) {}
    window.print = function () { request('print').catch(showError); };
    window.dispatchEvent(new Event('maggyk-native-ready'));
  }
  window.addEventListener('message',connect);
})();
