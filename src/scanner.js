import {receiptLines,parseGerman} from "./german.js";
import {today,categories,parseMoney,cents,validTransaction} from "./model.js";
export function parseReceipt(text){
 const rows=[];
 let total="",date="",pending;
 for(const raw of text.split(/\r?\n/)){
  const line=raw.trim();
  const stamp=line.match(/\b(\d{2})[./-](\d{2})[./-](\d{4})\b/);
  if(stamp){date=[stamp[3],stamp[2],stamp[1]].join("-");continue}
  const m=line.match(/^(.+?)\s+€?\s*(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d{2})?)\s*(?:€|EUR|[A-D])?$/i);
  if(!m)continue;
  let [,item,price]=m;
  const amount=parseMoney(price.replace(/[.,](?=\d{3}(?:[.,]|$))/g,""));
  if(!amount)continue;
  if(/^(?:total\b|summe|gesamt|zu zahlen|a pagar|importe total)/i.test(item)){total=amount;break}
  if(/^(subtotal|iva|mwst|cambio|bar\b|tarjeta|steuer|rabatt|descuento|efectivo|karte|vuelto)/i.test(item))continue;
  const q=item.match(/^(\d+(?:[,.]\d+)?)\s*(?:x{1,2}|×|stk\.?|kg)?\s+(.+)$/i);
  if(/^\d+\s*[x×]$/i.test(item)){pending=parseInt(item);continue}
  const quantity=q?Number(q[1].replace(",",".")):pending||1;
  pending=null;
  if(q)item=q[2];
  if(/\p{L}/u.test(item)) rows.push({item,quantity,amount});
 }
 return {rows,total,date};
}
export function scanner(){
 return `<article class="panel scan"><div class="controls"><button class="primary" id="camera">Abrir cámara</button>
 <button class="secondary" id="upload">Subir imagen</button><input hidden type="file" accept="image/*" id="file">
 <select aria-label="Idioma de la boleta" id="lang"><option value="deu">Alemán</option><option value="spa">Español</option></select></div>
 <p id="status" role="status">Elige el idioma antes de escanear. La imagen se procesa en este dispositivo.</p>
 <video hidden autoplay muted playsinline></video><button class="primary" hidden id="snap">Tomar foto</button>
 <form hidden id="review"><div class="scan-grid"><div><img alt="Boleta original"></div><div>
 <h2>Revisa tu compra</h2><p>Comprueba las cantidades y ajusta los descuentos en el importe de cada producto.</p>
 <label>Fecha<input type="date" id="purchase" required max="${today()}"></label>
 <div id="lines"></div><button type="button" class="secondary" id="more">+ Añadir producto</button>
 <label>Total de la boleta<input required inputmode="decimal" id="paid"></label>
 <p id="difference" aria-live="polite"></p><div class="controls"><button type="button" class="secondary" id="cancel">Descartar</button>
 <button type="button" class="primary" id="confirm" disabled>Confirmar y guardar</button></div></div></div></form></article>`;
}
export function mountScanner(money,save){
 const root=document.querySelector(".scan"), $=s=>root.querySelector(s);
 const video=$("video"), form=$("#review"),status=$("#status"),file=$("#file"),lines=$("#lines"),confirm=$("#confirm");
 let stream,url,alive=true,busy=false;
 function stop(){stream?.getTracks().forEach(t=>t.stop());video.srcObject=null;video.hidden=$("#snap").hidden=true}
 function reset(){stop();URL.revokeObjectURL(url);form.hidden=true;lines.replaceChildren();status.textContent="Puedes cargar otra boleta."}
 function lock(v){busy=v;for(const el of root.querySelectorAll("input,button,select"))el.disabled=v;if(!v)check()}
 function add({item="",quantity=1,amount=""}={}){
  const row=document.createElement("div");row.className="product";
  row.innerHTML=`<label>Ítem<input required maxlength="120"></label><label>Cantidad<input required type="number" step=".001" min=".001" max="1000000000"></label>
  <label>Importe total<input required inputmode="decimal"></label><label>Categoría<select>${categories.map(c=>"<option>"+c+"</option>").join("")}</select></label>
  <button type="button" class="text-button">Quitar</button>`;
  row.querySelectorAll("input").forEach((input,i)=>input.value=[item,quantity,amount][i]);
  row.querySelector("button").onclick=()=>{row.remove();check()};
  lines.append(row);check();
 }
 function check(){
  const rows=Array.from(lines.children,row=>{
   const [item,qty,price]=row.querySelectorAll("input");
   return {item:item.value.trim(),quantity:Number(qty.value),amount:parseMoney(price.value),date:$("#purchase").value,category:row.querySelector("select").value,note:"Boleta",type:"expense"};
  });
  const sum=rows.reduce((n,r)=>n+cents(r.amount),0),diff=cents(parseMoney($("#paid").value))-sum;
  $("#difference").textContent=Number.isFinite(diff)?`Productos · ${money(sum/100)}  /  Diferencia · ${money(diff/100)}`:"Completa los importes y el total pagado.";
  confirm.disabled=busy||!rows.length||diff!==0||!rows.every(validTransaction)||!form.checkValidity();
  return rows;
 }
 async function load(blob){
  if(!alive||!blob)return;
  reset();lock(true);status.textContent="Leyendo productos en tu dispositivo…";
  url=URL.createObjectURL(blob);$("img").src=url;
  let worker,parsed={rows:[]};
  try{
   await $("img").decode();
   const {createWorker}=await import("tesseract.js");
   const path=location.origin+"/ocr/";
   worker=await createWorker($("#lang").value,1,{workerBlobURL:false,workerPath:path+"worker.min.js",corePath:path+"tesseract-core-lstm.wasm.js",langPath:path.slice(0,-1),errorHandler:()=>{}});
   await worker.setParameters({tessedit_pageseg_mode:"6"});
   if ($("#lang").value==="deu") {
    const {data}=await worker.recognize(blob,{rotateAuto:true},{text:true,tsv:true});
    const spatial=parseGerman(receiptLines(data.tsv||""));
    const plain=parseGerman(data.text);
    const balanced=r=>r.rows.length && r.total && r.rows.reduce((n,x)=>n+cents(x.amount),0)===cents(r.total);
    parsed=balanced(spatial)?spatial:balanced(plain)||!spatial.rows.length?plain:spatial;
   } else parsed=parseReceipt((await worker.recognize(blob)).data.text);
   status.textContent=parsed.rows.length?"Comprueba cada fila con la foto. Las cantidades sin identificar se muestran como 1.":"No se identificaron productos. Completa las filas o toma otra foto.";
   if(parsed.discounts) status.textContent+=" Hay descuentos. Ajusta los importes antes de confirmar.";
  }catch{status.textContent="No se pudo leer la imagen. Puedes completar la compra a mano o intentar otra foto."}
  finally{worker?.terminate()}
  if(!alive)return;
  $("#purchase").value=parsed.date||today();$("#paid").value=parsed.total||"";
  form.hidden=false;parsed.rows.length?parsed.rows.forEach(add):add();lock(false);
 }
 $("#camera").onclick=async()=>{
  stop();
  try{
   stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});
   if(!alive)return stop();
   video.srcObject=stream;video.hidden=$("#snap").hidden=false;
   if(parsed.discounts) status.textContent+=" Hay descuentos. Ajusta los importes antes de confirmar.";
  }catch{status.textContent="Cámara no disponible. Usa localhost o HTTPS, autoriza la cámara o sube una foto."}
 };
 $("#snap").onclick=()=>{
  if(!video.videoWidth)return;
  const c=document.createElement("canvas");c.width=video.videoWidth;c.height=video.videoHeight;
  c.getContext("2d").drawImage(video,0,0);stop();c.toBlob(load);
 };
 $("#upload").onclick=()=>{stop();file.value="";file.click()};
 file.onchange=()=>load(file.files[0]);$("#more").onclick=()=>add();$("#cancel").onclick=reset;
 form.oninput=check;form.onsubmit=e=>e.preventDefault();
 confirm.onclick=async()=>{
  const rows=check();if(confirm.disabled||!alive)return;
  lock(true);
  try{await save(rows.map(r=>({...r,id:crypto.randomUUID()})))}finally{if(alive)lock(false)}
 };
 return ()=>{alive=false;reset()};
}
