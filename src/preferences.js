const palette={iris:"#6442bb",ocean:"#155bc7",pine:"#00735e",rose:"#b8295c",clay:"#ad481b",grape:"#883f95"};
export function applyLook(p={}){
 const root=document.documentElement;
 root.dataset.theme=p.theme==="night"?"night":"light";
 root.dataset.font=p.font||"modern";
 root.dataset.backdrop=p.backdrop||"plain";
 root.style.setProperty("--accent",palette[p.accent]||palette[p.theme==="night"?"ocean":"iris"]);
}
export function appearance(p={}){
 const select=(key,label,options)=>`<label>${label}<select name="${key}">${Object.entries(options).map(([v,n])=>`<option value="${v}" ${p[key]===v?"selected":""}>${n}</option>`).join("")}</select></label>`;
 return `<h2>Personalización</h2><p>Prueba los cambios aquí. Pulsa Guardar ajustes para conservarlos.</p>
 ${select("accent","Color principal",{auto:"Según el tema",iris:"Violeta",ocean:"Azul",pine:"Bosque",rose:"Frambuesa",clay:"Terracota",grape:"Ciruela"})}
 ${select("font","Tipografía",{modern:"Manrope",classic:"Georgia",system:"Sistema"})}
 ${select("backdrop","Fondo",{plain:"Liso",mist:"Aurora",dots:"Puntos",waves:"Anillos"})}
 <div class="sample">Vista previa · 1.234,56 €</div>`;
}
const entries=[
 ["¿Cómo reservo dinero?","Ajustes → Reservas de saldo → Añadir reserva. Escribe el objetivo y el importe y guarda los ajustes. Esto reduce el saldo libre sin registrar un gasto.","settings","#new-reserve"],
 ["¿Dónde cambio la moneda?","Ajustes → Moneda. Cambia la etiqueta de los importes sin convertirlos.","settings","[name=currency]"],
 ["¿Cómo cambio el tema?","Ajustes → Personalización y Tema. Prueba colores, fuentes y fondos antes de guardar.","settings","[name=theme]"],
 ["¿Cómo descargo el Excel?","Reportes → Selecciona un día de la semana → Descargar Excel con gráfico.","reports","#week"],
 ["¿Cómo filtro mis movimientos?","Movimientos → Elige mes, tipo y categoría para consultar los totales.","transactions","#filter"],
 ["¿Cómo ingreso una boleta?","Boletas → Cámara o imagen. Revisa cada fila y el total antes de confirmar.","scan","#camera"],
 ["¿Cómo calculo el precio unitario?","Nuevo movimiento → Ingresa el importe total, el ítem y la cantidad. En Movimientos verás el valor por unidad.","transactions","#add"]
];
export function help(){
 return `<article class="panel faq"><button class="primary" id="tour">Ver recorrido</button>${entries.map(([q,a,t,s])=>`<details><summary>${q}</summary><p>${a}</p><button class="secondary" data-tab="${t}" data-target="${s}">Ir a la sección →</button></details>`).join("")}</article>`;
}
export function tour(open){
 const steps=[["Tu resumen","Consulta tu saldo y usa Reservar saldo para apartar dinero para gastos futuros."],["Registra una compra","En Nuevo movimiento escribe el total pagado. Añade ítem y cantidad para ver su precio unitario."],["Escanea una boleta","En Boletas revisa las filas detectadas. Solo se registran al confirmar."],["Consulta tus cuentas","Filtra en Movimientos, descarga Excel desde Reportes y personaliza en Ajustes. Puedes repetir este recorrido en Ayuda."]];
 open('<div id="steps"></div>');
 const box=document.querySelector("#steps");
 function show(i){
  box.innerHTML=`<small>Mi bolsillo · ${i+1} de 4</small><h2>${steps[i][0]}</h2><p>${steps[i][1]}</p><div class="controls"><button class="secondary">Omitir</button><button class="primary">${i===3?"Empezar":"Siguiente"}</button></div>`;
  const close=()=>box.closest("dialog").close();
  box.querySelector(".secondary").onclick=close;
  box.querySelector(".primary").onclick=i===3?close:()=>show(i+1);
 }
 show(0);
}
