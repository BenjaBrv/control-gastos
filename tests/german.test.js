import {test} from "node:test";
import assert from "node:assert/strict";
import {receiptLines,parseGerman} from "../src/german.js";
test("columnas separadas y ligeramente desplazadas",()=>{
 const word=(x,y,t)=>[5,1,1,1,1,1,x,y,40,18,90,t].join("\t");
 const text=receiptLines([word(10,30,"Brot"),word(10,70,"Milch"),word(600,33,"1,99A"),word(600,68,"0,89")].join("\n"));
 assert.deepEqual(parseGerman(text).rows.map(r=>[r.item,r.amount]),[["Brot",1.99],["Milch",0.89]]);
});
test("precio unitario intermedio, importe derecho y fecha bajo el pago",()=>{
 const r=parseGerman("Eier 3 x 0,50    1,50 B\nSUMME EUR 1,50\nBAR 5,00\n19.12.26");
 assert.deepEqual(r.rows,[{item:"Eier",quantity:3,amount:1.5}]);
 assert.equal(r.total,1.5);assert.equal(r.date,"2026-12-19");
});
test("descuentos y subtotal no cuentan como compras",()=>{
 const r=parseGerman("Brot 2, 50 A\nZwischensumme 2,50\nRabatt 0,50-\nGesamt 2,00");
 assert.equal(r.rows.length,1);assert.equal(r.discounts,true);assert.equal(r.total,2);
});
