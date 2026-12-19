import test from "node:test";
import assert from "node:assert/strict";
import {parseReceipt} from "../src/scanner.js";
import {validTransaction} from "../src/model.js";
test("la cantidad no multiplica el importe de la fila",()=>{
 const data=parseReceipt("19.12.2026\n3 Xx Huevos 1,50\nPan 2,00\nTOTAL 3,50\nBar 5,00");
 assert.deepEqual(data,{date:"2026-12-19",total:3.5,rows:[
 {item:"Huevos",quantity:3,amount:1.5},{item:"Pan",quantity:1,amount:2}]});
});
test("boleta alemana con cantidad en línea separada",()=>{
 const data=parseReceipt("3 x 0,50\nEier 1,50 A\nSUMME 1,50");
 assert.equal(data.total,1.5);
 assert.equal(data.rows[0].quantity,3);
});
test("acepta movimientos previos y rechaza cantidades inválidas",()=>{
 const t={date:"2026-12-19",amount:1.5,type:"expense",note:"",category:"Alimentación"};
 assert.ok(validTransaction(t));
 for(const quantity of [0,-1,Infinity,"3"])assert.ok(!validTransaction({...t,quantity}));
});
