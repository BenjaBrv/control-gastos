// Tesseract may read the entire price column after the product column.
// Reassemble words in image space, independent of OCR block order.
export function receiptLines(tsv) {
  const words = [];
  for (const line of tsv.split(/\r?\n/)) {
    const cells = line.split("\t");
    if (cells[0] !== "5" || !cells[11]?.trim()) continue;
    const [x,y,w,h] = cells.slice(6,10).map(Number);
    if (w>0 && h>0) words.push({x,mid:y+h/2,h,text:cells[11].trim()});
  }
  if (!words.length) return "";
  const height = words.map(w=>w.h).sort((a,b)=>a-b)[Math.floor(words.length/2)];
  const lines = [];
  for (const word of words.sort((a,b)=>a.mid-b.mid)) {
    let line = lines.at(-1);
    if (!line || word.mid-line.mid > height*0.68) {
      line = {mid:word.mid,words:[]};
      lines.push(line);
    }
    line.mid += (word.mid-line.mid)/(line.words.length+1);
    line.words.push(word);
  }
  return lines.map(l=>l.words.sort((a,b)=>a.x-b.x).map(w=>w.text).join(" ")).join("\n");
}

export function parseGerman(text) {
  const rows=[];
  const stamp=text.match(/\b(\d{2})[./-](\d{2})[./-](\d{2}(?:\d{2})?)\b/);
  const date=stamp ? stamp[3].padStart(4,"20")+"-"+stamp[2]+"-"+stamp[1] : "";
  let total="", pending, discounts=false;
  for (let raw of text.split(/\r?\n/)) {
    const line=raw.trim().replace(/(\d)\s*([,.])\s*(\d{2})\b/g,"$1$2$3");
    if (/^(zwischen.?summe|mwst|ust\b|steuer|netto|brutto|rückgeld|gegeben|bar\b|kartenzahlung|ec[- ]karte|girocard|visa|mastercard|zahlung|ersparnis|sie sparen|bon[- ]?nr)/i.test(line)) continue;
    // Anchor the line amount at the right edge, allowing tax codes and currency.
    const end=line.match(/(?:^|\s|€)(-?\d+(?:\.\d{3})*[,\.]\d{2})(-?)\s*(?:(?:EUR|€|[A-D*])\s*)*$/i);
    if (!end) continue;
    const amount=Number(end[1].replace(/\.(?=\d{3}[.,])/g,"").replace(",","."));
    let item=line.slice(0,end.index).trim().replace(/(?:\s*EUR|\s*€|\s*[:.]+)$/i,"").trim();
    if (/^(?:summe|gesamt(?:betrag|summe)?|endbetrag|zu zahlen|total|betrag)\b/i.test(item)) {
      total=amount;break;
    }
    if (amount<0 || end[2] || /rabatt|coupon|gutschein|nachlass/i.test(item)) {
      discounts=true; pending=undefined;continue;
    }
    if (!amount) continue;
    const detail=item.match(/^(\d+(?:[,.]\d+)?)\s*(?:x{1,2}|×|stk\.?|stück|kg)\s*(?:à|x|je)?$/i);
    if (detail) {pending={quantity:Number(detail[1].replace(",",".")),unit:amount};continue}
    const qty= item.match(/(?:^|\s)(\d+(?:[,.]\d+)?)\s*(?:x{1,2}|×|stk\.?|stück|kg)(?:\s*(?:à|x|je)?\s*\d+[.,]\d{2}(?:\s*€)?(?:\s*\/kg)?)?(?=\s|$)/i);
    let quantity=1;
    if (qty) {
      quantity=Number(qty[1].replace(",","."));
      item=item.replace(qty[0]," ").trim();
    } else if (pending && Math.round(pending.quantity*pending.unit*100)===Math.round(amount*100)) {
      quantity=pending.quantity;
    }
    pending=undefined;
    if (/\p{L}/u.test(item)) rows.push({item,quantity,amount});
  }
  return {rows,date,total,discounts};
}
