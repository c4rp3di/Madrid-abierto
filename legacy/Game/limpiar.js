'use strict';
/* borra las fachadas capturadas con la versión fallida */
try{indexedDB.deleteDatabase('madrid-fachadas')}catch(e){}
