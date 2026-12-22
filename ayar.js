const bellek = (m => ({ getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => { m.set(k, String(v)); }, removeItem: k => { m.delete(k); } }))(new Map());
firebase.initializeApp({"apiKey":"AIzaSyCPiPHTWnan7CUXDmpITpNtPSV8qGbvTII","appId":"1:426269377755:web:a20adf57c6e675bea638fe","authDomain":"etuttakip-fmv.firebaseapp.com","databaseURL":"","messagingSenderId":"426269377755","projectId":"etuttakip-fmv","storageBucket":"etuttakip-fmv.firebasestorage.app"});
firebase.auth().setPersistence('none');
