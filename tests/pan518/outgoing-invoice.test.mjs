import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {nativeTradeFixture} from '../fixtures/pan515/native-trade-fixture.mjs';
import * as trade from '../../src/pan515/trade-state.mjs';
import * as inv from '../../src/pan518/outgoing-invoice.mjs';
import {digest} from '../../src/pan473/scope-profile.mjs';
import common from '../../contracts/trade/common-trade-01-v1.json' with {type:'json'};


import {openNative,canonicalJson} from '../../src/pan473/scope-profile.mjs';
// Reconstruct a legacy database in the test fixture, never via production issuance.
function seedLegacy(root){
  const binding=trade.readPan515TradeState({root}).binding;
  const db=openNative(root,'target',false);
  try{
    db.exec('CREATE TABLE pan518_binding(id INTEGER PRIMARY KEY CHECK(id=1),record TEXT NOT NULL);CREATE TABLE pan518_documents(revision INTEGER PRIMARY KEY,business_key TEXT UNIQUE NOT NULL,record TEXT NOT NULL);CREATE TABLE pan518_archive(revision INTEGER PRIMARY KEY,document_key TEXT NOT NULL,record TEXT NOT NULL);CREATE TABLE pan518_validator(revision INTEGER PRIMARY KEY,document_key TEXT NOT NULL,record TEXT NOT NULL);');
    db.prepare('INSERT INTO pan518_binding VALUES(1,?)').run(canonicalJson({
      schemaVersion:inv.PAN518_PROFILE_V1,leadingStore:'PAN472_TARGET_SQLITE',tradeBindingDigest:digest(binding),
      currency:'EUR',archiveStoreId:'SYN-ARCHIVE-01',bundle:makeBundle(),qualification:{scope:'LOCAL_SYNTHETIC_ONLY'},authority:{productivePostingAuthorized:false}}));
    for(const table of ['pan518_binding','pan518_documents','pan518_archive','pan518_validator']){
      for(const op of ['UPDATE','DELETE'])db.exec(`CREATE TRIGGER ${table}_${op.toLowerCase()}_immutable BEFORE ${op} ON ${table} BEGIN SELECT RAISE(ABORT,'PAN518_HISTORY_IMMUTABLE_DENIED'); END`);
    }
  }finally{db.close();}
}
function seedPreview(preview,args){
  const result=preview(args);
  if(result.outcome==='PREVIEW_ONLY'){
    const db=openNative(args.root,'target',false),d=result.document;
    try{db.prepare('INSERT INTO pan518_documents VALUES(?,?,?)').run(d.revision,d.businessKey,canonicalJson(d));}
    finally{db.close();}
  }
  return result;
}
const legacyInvoice=args=>seedPreview(inv.previewPan518Invoice,args);
const legacyCredit=args=>seedPreview(inv.previewPan518Credit,args);

const owner='LOCAL_SYNTHETIC_OWNER';
const command=(kind,revision,id,quantity,referenceId=null,extra={})=>({schemaVersion:'pansphaira.pan517/fulfilment-command/v1',effectId:id,transportId:'synthetic:transport-'+id.toLowerCase(),expectedRevision:revision,orderId:'SO-01',lineId:'1',articleId:'ARTICLE-A',warehouseId:'WH-01',unit:'STK',kind,quantity,referenceId,effectiveAt:'2026-06-29T10:00:00Z',reason:'Explicit local synthetic fulfilment evidence',...extra});
const apply=(root,c)=>trade.executePan515TradeCommand({root,command:c,grant:trade.authorizePan515TradeCommand({root,command:c,owner})});
async function prepared({dispatch=true,kosit=false}={}){
  const f=await nativeTradeFixture({common:true});
  try{
    trade.initializePan515TradeState({root:f.root,owner,caseId:common.id});
    apply(f.root,command('PROMISE',0,'PR-01',10,null,{effectiveAt:common.sales_order.accepted_at,promise:{revision:1,kind:'DISPATCH',dueAt:common.sales_order.promised_dispatch_at,previousPromiseDigest:null,sourceReference:'COMMON-TRADE-01.sales_order'}}));
    for(const [i,r] of common.receipts.entries())apply(f.root,{...command('RECEIPT',i+1,r.id,r.accepted_quantity,common.purchase_order.id,{effectiveAt:r.accepted_at,sourceLineId:'1'}),schemaVersion:'pansphaira.pan515/trade-command/v1'});
    apply(f.root,{...command('RESERVE',3,'RS-01',10,null,{effectiveAt:common.reservation_events[0].at}),schemaVersion:'pansphaira.pan515/trade-command/v1'});
    if(dispatch){
      apply(f.root,command('PICK',4,'PK-01',8,'RS-01'));
      apply(f.root,command('PACK',5,'PA-01',8,'PK-01'));
      apply(f.root,command('ISSUE',6,'SH-01',8,'PA-01',{reservationId:'RS-01',reservationEventId:'RC-01',dispatchNoteId:'DN-01',physicalEvidenceId:'EV-01',promiseRevision:1,effectiveAt:common.shipments[0].dispatched_at}));
    }
    if(kosit)inv.initializePan518Outgoing({root:f.root,owner,archiveStoreId:'LOCAL-ORIGINALS'});
    else seedLegacy(f.root);
    return f;
  }catch(e){f.close();throw e;}
}
function makeBundle({profileVersion='3.0',currency='EUR',vatRateBps=1900}={}){
  const taxConfig={schemaVersion:'pansphaira.pan518/tax-config/v1',currency,vatRateBps,rounding:'HALF_UP'};
  taxConfig.configDigest=digest(taxConfig);
  const core={schemaVersion:'pansphaira.pan518/xrechnung-bundle/v1',profileId:'XRECHNUNG-3.0',profileVersion,
    validator:{id:'synthetic:xrechnung-validator',version:'1.0.0-synthetic-pin',digest:'a'.repeat(64)},
    taxConfig,runtimeDigest:'b'.repeat(64)};
  return {...core,bundleDigest:digest(core)};
}
const sha=buf=>createHash('sha256').update(buf).digest('hex');
// Forged bundle: attacker values with every digest recomputed, so only an
// exact authoritative pin (not self-consistency) can reject it.
function forgedBundle(over={}){
  const b=makeBundle(); const core={...b,...over}; delete core.bundleDigest;
  return {...core,bundleDigest:digest(core)};
}
// Fully self-consistent forgery: recompute totals + XML from the forged
// inputs and re-digest, so only a check against the pinned bundle /
// pinned contract price (not against the document itself) can reject it.
const forged=(doc,{vatRateBps,unitNetMinor,taxMinorDelta=0}={})=>{
  const amounts=inv.computePan518Amounts({quantity:doc.quantity,unitNetMinor:unitNetMinor??doc.line.unitNetMinor,vatRateBps:vatRateBps??doc.vatRateBps,credit:doc.kind==='CREDIT_NOTE'});
  const t={...doc,vatRateBps:vatRateBps??doc.vatRateBps,
    line:{...doc.line,unitNetMinor:unitNetMinor??doc.line.unitNetMinor,netMinor:amounts.netMinor},
    totals:{netMinor:amounts.netMinor,taxMinor:amounts.taxMinor+taxMinorDelta,grossMinor:amounts.grossMinor+taxMinorDelta}};
  t.xml=inv.buildPan518Xml(t);t.xmlSha256=sha(t.xml);const {documentDigest:_d,...core}=t;t.documentDigest=digest(core);return t;
};
// Recompute both digests after an XML edit, so a rejection can only come
// from the structural XML check, never from the digest guard.
const redigested=(doc,xml)=>{const t={...doc,xml};t.xmlSha256=sha(xml);const {documentDigest:_d,...core}=t;t.documentDigest=digest(core);return t;};

test('AC1 confirmed dispatch is billed exactly once; partial then remainder, retry reconciles',async()=>{
  const f=await prepared();try{
    const first=legacyInvoice({root:f.root,owner,shipmentId:'SH-01',quantity:3,issueDate:'2026-06-30'});
    assert.equal(first.outcome,'PREVIEW_ONLY');assert.equal(first.document.documentNumber,'RE-2026-0001');
    assert.deepEqual(first.document.totals,{netMinor:30000,taxMinor:5700,grossMinor:35700});
    assert.equal(legacyInvoice({root:f.root,owner,shipmentId:'SH-01',quantity:3,issueDate:'2026-06-30'}).outcome,'RECONCILED_NO_DUPLICATE');
    const rest=legacyInvoice({root:f.root,owner,shipmentId:'SH-01',issueDate:'2026-06-30'});
    assert.equal(rest.document.quantity,5);assert.equal(rest.document.documentNumber,'RE-2026-0002');
    assert.throws(()=>legacyInvoice({root:f.root,owner,shipmentId:'SH-01',issueDate:'2026-06-30'}),/PAN518_ALREADY_FULLY_BILLED_DENIED/);
    assert.throws(()=>legacyInvoice({root:f.root,owner,shipmentId:'SH-99',issueDate:'2026-06-30'}),/PAN518_CONFIRMED_FULFILMENT_BASIS_REQUIRED_DENIED/);
    assert.equal(inv.readPan518Outgoing({root:f.root}).documents.length,2);
  }finally{f.close();}
});
test('AC1/negative: invoice without confirmed dispatch and over-billing are denied',async()=>{
  const f=await prepared({dispatch:false});try{
    assert.throws(()=>legacyInvoice({root:f.root,owner,shipmentId:'SH-01',issueDate:'2026-06-30'}),/PAN518_CONFIRMED_FULFILMENT_BASIS_REQUIRED_DENIED/);
    assert.throws(()=>legacyInvoice({root:f.root,owner,shipmentId:'SH-02',issueDate:'2026-07-03'}),/PAN518_CONFIRMED_FULFILMENT_BASIS_REQUIRED_DENIED/);
  }finally{f.close();}
  const g=await prepared();try{
    assert.throws(()=>legacyInvoice({root:g.root,owner,shipmentId:'SH-01',quantity:9,issueDate:'2026-06-30'}),/PAN518_OVERBILLING_DENIED/);
    assert.equal(inv.readPan518Outgoing({root:g.root}).documents.length,0);
  }finally{g.close();}
});
test('AC1 credit carries stable correction reference, is signed, and cannot over-credit or duplicate',async()=>{
  const f=await prepared();try{
    const invoice=legacyInvoice({root:f.root,owner,shipmentId:'SH-01',issueDate:'2026-06-30'}).document;
    const credit=legacyCredit({root:f.root,owner,invoiceDocumentNumber:invoice.documentNumber,quantity:1,issueDate:'2026-07-05',reason:'Synthetic return credit'});
    assert.equal(credit.document.kind,'CREDIT_NOTE');assert.deepEqual(credit.document.correctionOf,[invoice.documentNumber,'1',invoice.documentDigest]);
    assert.deepEqual(credit.document.totals,{netMinor:-10000,taxMinor:-1900,grossMinor:-11900});
    assert.ok(credit.document.xml.includes('<CreditNote '));assert.ok(credit.document.xml.includes('<cac:CreditNoteLine>'));assert.ok(credit.document.xml.includes('<cbc:TaxAmount currencyID="EUR">19.00</cbc:TaxAmount>'));
    assert.equal(legacyCredit({root:f.root,owner,invoiceDocumentNumber:invoice.documentNumber,quantity:1,issueDate:'2026-07-05',reason:'Synthetic return credit'}).outcome,'RECONCILED_NO_DUPLICATE');
    assert.throws(()=>legacyCredit({root:f.root,owner,invoiceDocumentNumber:invoice.documentNumber,quantity:8,issueDate:'2026-07-06',reason:'Too much'}),/PAN518_CREDIT_EXCEEDS_INVOICED_DENIED/);
    assert.throws(()=>legacyCredit({root:f.root,owner,invoiceDocumentNumber:'RE-2026-9999',quantity:1,issueDate:'2026-07-06',reason:'No original'}),/PAN518_ORIGINAL_INVOICE_REQUIRED_DENIED/);
    assert.equal(inv.readPan518Outgoing({root:f.root}).documents.length,2);
  }finally{f.close();}
});
test('AC2 redigested forgeries against pinned tax config and contract price are denied',async()=>{
  const f=await prepared();try{
    const doc=legacyInvoice({root:f.root,owner,shipmentId:'SH-01',issueDate:'2026-06-30'}).document; // qty 8, pinned 10000, 19%
    const binding={bundle:makeBundle()};
    inv.verifyPan518Document(doc,binding); // unmodified passes
    // Wrong VAT (16%), totals + XML + digests all recomputed from 16%: self-consistent.
    assert.throws(()=>inv.verifyPan518Document(forged(doc,{vatRateBps:1600}),binding),/PAN518_DOCUMENT_TAX_CONFIG_DENIED/);
    // Wrong unit price (1.00 instead of pinned 10000), likewise fully re-digested.
    assert.throws(()=>inv.verifyPan518Document(forged(doc,{unitNetMinor:100}),binding),/PAN518_PINNED_UNIT_PRICE_DENIED/);
    // 1-cent tax drift, also fully re-digested (XML rebuilt from the drifted totals).
    assert.throws(()=>inv.verifyPan518Document(forged(doc,{taxMinorDelta:1}),binding),/PAN518_AMOUNT_RECOMPUTATION_DENIED/);
    // Document at the bundle's 19% checked against a different, validly digested 16% bundle:
    // its bundle/tax-config digests no longer match that binding.
    assert.throws(()=>inv.verifyPan518Document(doc,{bundle:makeBundle({vatRateBps:1600})}),/PAN518_DOCUMENT_BUNDLE_DRIFT_DENIED/);
    // Credit note with forged VAT must be rejected the same way.
    const credit=legacyCredit({root:f.root,owner,invoiceDocumentNumber:doc.documentNumber,quantity:1,issueDate:'2026-07-05',reason:'Synthetic return credit'}).document;
    assert.throws(()=>inv.verifyPan518Document(forged(credit,{vatRateBps:1600}),binding),/PAN518_DOCUMENT_TAX_CONFIG_DENIED/);
    assert.throws(()=>inv.verifyPan518Document(forged(credit,{unitNetMinor:100}),binding),/PAN518_PINNED_UNIT_PRICE_DENIED/);
  }finally{f.close();}
});
test('AC2 independent recomputation catches 1-cent tampering, wrong tax config and currency mix',async()=>{
  const f=await prepared();try{
    const doc=legacyInvoice({root:f.root,owner,shipmentId:'SH-01',issueDate:'2026-06-30'}).document;
    const binding={bundle:makeBundle()};
    assert.throws(()=>inv.verifyPan518Document({...doc,totals:{...doc.totals,netMinor:doc.totals.netMinor+1}},binding),/PAN518_AMOUNT_RECOMPUTATION_DENIED/);
    assert.throws(()=>inv.verifyPan518Document({...doc,totals:{...doc.totals,taxMinor:doc.totals.taxMinor+1},currency:'USD'},binding),/PAN518_CURRENCY_MIX_DENIED/);
    assert.throws(()=>inv.verifyPan518Document({...doc,vatRateBps:1600},binding),/PAN518_DOCUMENT_TAX_CONFIG_DENIED/);
    assert.deepEqual(inv.computePan518Amounts({quantity:1,unitNetMinor:333,vatRateBps:1900}),{netMinor:333,taxMinor:63,grossMinor:396,netAbsoluteMinor:333,taxAbsoluteMinor:63,grossAbsoluteMinor:396});
  }finally{f.close();}
});
test('AC2 XML amounts are checked in every occurrence after digest recomputation',async()=>{
  const f=await prepared();try{
    const doc=legacyInvoice({root:f.root,owner,shipmentId:'SH-01',issueDate:'2026-06-30'}).document; // qty 8, unit 100.00, tax 152.00
    const binding={bundle:makeBundle()};
    inv.verifyPan518Document(doc,binding); // unmodified passes
    // First TaxAmount only (second still correct): existence check would pass.
    assert.throws(()=>inv.verifyPan518Document(redigested(doc,doc.xml.replace('>152.00</cbc:TaxAmount>','>999.99</cbc:TaxAmount>')),binding),/PAN518_XML_AMOUNT_MISMATCH_DENIED/);
    // Second TaxAmount only: replace the last occurrence.
    assert.throws(()=>inv.verifyPan518Document(redigested(doc,(()=>{let n=0;return doc.xml.replace(/>152\.00<\/cbc:TaxAmount>/g,m=>++n===2?'>999.99</cbc:TaxAmount>':m);})()),binding),/PAN518_XML_AMOUNT_MISMATCH_DENIED/);
    // Quantity, unit price, both LineExtensionAmount positions, gross/payable, rate.
    assert.throws(()=>inv.verifyPan518Document(redigested(doc,doc.xml.replace('<cbc:InvoicedQuantity unitCode="C62">8</cbc:InvoicedQuantity>','<cbc:InvoicedQuantity unitCode="C62">7</cbc:InvoicedQuantity>')),binding),/PAN518_XML_AMOUNT_MISMATCH_DENIED/);
    assert.throws(()=>inv.verifyPan518Document(redigested(doc,doc.xml.replace('<cbc:PriceAmount currencyID="EUR">100.00</cbc:PriceAmount>','<cbc:PriceAmount currencyID="EUR">1.00</cbc:PriceAmount>')),binding),/PAN518_XML_AMOUNT_MISMATCH_DENIED/);
    assert.throws(()=>inv.verifyPan518Document(redigested(doc,doc.xml.replace('>800.00</cbc:LineExtensionAmount>','>700.00</cbc:LineExtensionAmount>')),binding),/PAN518_XML_AMOUNT_MISMATCH_DENIED/);
    assert.throws(()=>inv.verifyPan518Document(redigested(doc,doc.xml.replace(/>952\.00<\/cbc:TaxInclusiveAmount>/, '>952.01</cbc:TaxInclusiveAmount>')),binding),/PAN518_XML_AMOUNT_MISMATCH_DENIED/);
    assert.throws(()=>inv.verifyPan518Document(redigested(doc,doc.xml.replace(/>952\.00<\/cbc:PayableAmount>/, '>952.01</cbc:PayableAmount>')),binding),/PAN518_XML_AMOUNT_MISMATCH_DENIED/);
    assert.throws(()=>inv.verifyPan518Document(redigested(doc,doc.xml.replace('<cbc:Percent>19.00</cbc:Percent>','<cbc:Percent>16.00</cbc:Percent>')),binding),/PAN518_XML_AMOUNT_MISMATCH_DENIED/);
    // Currency mix inside the XML only, and wrong quantity tag.
    assert.throws(()=>inv.verifyPan518Document(redigested(doc,doc.xml.replace('currencyID="EUR"','currencyID="USD"')),binding),/PAN518_XML_AMOUNT_MISMATCH_DENIED/);
    assert.throws(()=>inv.verifyPan518Document(redigested(doc,doc.xml.replace('InvoicedQuantity','CreditedQuantity')),binding),/PAN518_XML_AMOUNT_MISMATCH_DENIED/);
    // Credit note: CreditedQuantity / negative amounts must also be exact.
    const credit=legacyCredit({root:f.root,owner,invoiceDocumentNumber:doc.documentNumber,quantity:1,issueDate:'2026-07-05',reason:'Synthetic return credit'}).document;
    inv.verifyPan518Document(credit,binding);
    assert.throws(()=>inv.verifyPan518Document(redigested(credit,credit.xml.replace('<cbc:CreditedQuantity unitCode="C62">1</cbc:CreditedQuantity>','<cbc:CreditedQuantity unitCode="C62">2</cbc:CreditedQuantity>')),binding),/PAN518_XML_AMOUNT_MISMATCH_DENIED/);
    assert.throws(()=>inv.verifyPan518Document(redigested(credit,credit.xml.replace('>19.00</cbc:TaxAmount>','>18.99</cbc:TaxAmount>')),binding),/PAN518_XML_AMOUNT_MISMATCH_DENIED/);
  }finally{f.close();}
});
test('AC3 bundle pins exactly XRechnung 3.0, validator, tax config and runtime; drift is denied',async()=>{
  assert.throws(()=>inv.verifyPan518Bundle(makeBundle({profileVersion:'2.0'})),/PAN518_XRECHNUNG_30_BUNDLE_REQUIRED_DENIED/);
  const tampered=makeBundle();tampered.runtimeDigest='c'.repeat(64);
  assert.throws(()=>inv.verifyPan518Bundle(tampered),/PAN518_RUNTIME_PIN_MISMATCH_DENIED/); // pin checked before bundle digest
  // Re-digested forgeries: exact pins, not self-consistency, must reject.
  inv.verifyPan518Bundle(makeBundle()); // pinned baseline passes
  assert.deepEqual(inv.PAN518_PINNED_VALIDATOR,{id:'synthetic:xrechnung-validator',version:'1.0.0-synthetic-pin',digest:'a'.repeat(64)});
  assert.equal(inv.PAN518_PINNED_RUNTIME_DIGEST,'b'.repeat(64));
  assert.throws(()=>inv.verifyPan518Bundle(forgedBundle({validator:{id:'attacker:fake',version:'9.9.9',digest:'f'.repeat(64)}})),/PAN518_VALIDATOR_PIN_MISMATCH_DENIED/);
  assert.throws(()=>inv.verifyPan518Bundle(forgedBundle({validator:{id:'synthetic:xrechnung-validator',version:'9.9.9',digest:'a'.repeat(64)}})),/PAN518_VALIDATOR_PIN_MISMATCH_DENIED/);
  assert.throws(()=>inv.verifyPan518Bundle(forgedBundle({validator:{id:'synthetic:xrechnung-validator',version:'1.0.0-synthetic-pin',digest:'f'.repeat(64)}})),/PAN518_VALIDATOR_PIN_MISMATCH_DENIED/);
  assert.throws(()=>inv.verifyPan518Bundle(forgedBundle({runtimeDigest:'e'.repeat(64)})),/PAN518_RUNTIME_PIN_MISMATCH_DENIED/);
  // A forged bundle must also be refused at initialization, not only by verifyPan518Bundle.
  const g=await nativeTradeFixture({common:true});
  try{ assert.throws(()=>inv.initializePan518Outgoing({root:g.root,owner,bundle:forgedBundle({validator:{id:'attacker:fake',version:'9.9.9',digest:'f'.repeat(64)}}),archiveStoreId:'SYN-ARCHIVE-01'}),/PAN518_VALIDATOR_PIN_MISMATCH_DENIED/); }
  finally{g.close();}
  const f=await prepared();try{
    const doc=legacyInvoice({root:f.root,owner,shipmentId:'SH-01',issueDate:'2026-06-30'}).document;
    const confirmation={validatorId:'synthetic:xrechnung-validator',validatorVersion:'1.0.0-synthetic-pin',validatorDigest:'a'.repeat(64),bundleDigest:inv.readPan518Outgoing({root:f.root}).bundleDigest,runId:'synthetic:run-01',result:'PASS',confirmedAt:'2026-06-30T12:00:00Z'};
    assert.equal(inv.recordPan518ValidatorConfirmation({root:f.root,owner,businessKey:doc.businessKey,confirmation}).outcome,'VALIDATOR_CONFIRMED_LOCAL_EVIDENCE');
    assert.deepEqual(inv.recordPan518ValidatorConfirmation({root:f.root,owner,businessKey:doc.businessKey,confirmation}).qualification,{localEvidenceConfirmed:true,externalValidatorConfirmed:false,legalConformanceClaimed:false});
    const rb=inv.readPan518Outgoing({root:f.root});
    assert.equal(rb.documents[0].validatorStatus,'VALIDATED_LOCAL_EVIDENCE');assert.equal(rb.documents[0].validatorConfirmed,true);
    assert.equal(rb.validatorConfirmations.length,1);assert.equal(rb.validatorConfirmations[0].runId,'synthetic:run-01');
    assert.equal(rb.validatorConfirmations[0].documentDigest,doc.documentDigest);assert.equal(rb.validatorConfirmations[0].xmlSha256,doc.xmlSha256);
    assert.equal(inv.recordPan518ValidatorConfirmation({root:f.root,owner,businessKey:doc.businessKey,confirmation}).outcome,'RECONCILED_NO_DUPLICATE');
    assert.throws(()=>inv.recordPan518ValidatorConfirmation({root:f.root,owner,businessKey:doc.businessKey,confirmation:{...confirmation,runId:'synthetic:run-02'}}),/PAN518_VALIDATOR_CONFIRMATION_DUPLICATE_DENIED/);
    for(const el of ['AccountingSupplierParty','AccountingCustomerParty','TaxTotal','TaxSubtotal','PaymentMeans','LegalMonetaryTotal','TaxScheme'])
      assert.ok(doc.xml.includes(`<cac:${el}>`),el);
    assert.ok(doc.xml.includes('<cac:InvoiceLine>'));assert.ok(doc.xml.includes('<cbc:TaxAmount currencyID="EUR">152.00</cbc:TaxAmount>'));
    const binding={bundle:makeBundle()};
    assert.throws(()=>inv.verifyPan518Document(redigested(doc,doc.xml.replace('>152.00</cbc:TaxAmount>','>152.01</cbc:TaxAmount>')),binding),/PAN518_XML_AMOUNT_MISMATCH_DENIED/);
    assert.throws(()=>inv.recordPan518ValidatorConfirmation({root:f.root,owner,businessKey:doc.businessKey,confirmation:{...confirmation,validatorDigest:'d'.repeat(64)}}),/PAN518_VALIDATOR_CONFIRMATION_BINDING_DENIED/);
    assert.throws(()=>inv.recordPan518ValidatorConfirmation({root:f.root,owner,businessKey:doc.businessKey,confirmation:{...confirmation,result:'FAIL'}}),/PAN518_VALIDATOR_CONFIRMATION_BINDING_DENIED/);
    assert.throws(()=>inv.structuralPan518XmlCheck('<?xml version="1.0"?><!DOCTYPE Invoice [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><Invoice/>'),/PAN518_XML_EXTERNAL_RESOURCE_DENIED/);
  }finally{f.close();}
});
test('AC2/negative: external XML resource references are denied even after re-digestion',async()=>{
  const f=await prepared();try{
    const doc=legacyInvoice({root:f.root,owner,shipmentId:'SH-01',issueDate:'2026-06-30'}).document;
    const binding={bundle:makeBundle()};
    inv.verifyPan518Document(doc,binding); // unmodified (xmlns http URIs) passes
    const inject=(xml,insert,anchor='</Invoice>')=>xml.replace(anchor,insert+anchor);
    const variants={
      noNamespaceSchemaLocationAttr: inject(doc.xml,'<xsi:noNamespaceSchemaLocation="http://example.invalid/x.xsd"/>'),
      schemaLocationAttr: inject(doc.xml,'<xsi:schemaLocation="urn:ns http://example.invalid/x.xsd"/>'),
      schemaLocationElement: inject(doc.xml,'<xs:schemaLocation>http://example.invalid/x.xsd</xs:schemaLocation>'),
      xsImport: inject(doc.xml,'<xs:import namespace="urn:ns" schemaLocation="http://example.invalid/x.xsd"/>'),
      xsInclude: inject(doc.xml,'<xs:include schemaLocation="http://example.invalid/x.xsd"/>'),
      xiIncludeHttp: inject(doc.xml,'<xi:include xmlns:xi="http://www.w3.org/2001/XInclude" href="http://example.invalid/frag.xml"/>'),
      protocolRelativeHref: inject(doc.xml,'<a href="//example.invalid/x"/>'),
      ftpHref: inject(doc.xml,'<a href="ftp://example.invalid/x"/>'),
      fileHref: inject(doc.xml,'<a href="file:///etc/passwd"/>'),
      stylesheetPI: '<?xml-stylesheet type="text/xsl" href="http://example.invalid/s.xsl"?>\n'+doc.xml,
      xmlBase: doc.xml.replace('<Invoice ','<Invoice xml:base="http://example.invalid/" '),
      externalEntity: doc.xml.replace('<?xml version="1.0" encoding="UTF-8"?>','<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE Invoice [<!ENTITY xxe SYSTEM "file:///etc/passwd">]>'),
    };
    for(const [name,xml] of Object.entries(variants)){
      assert.throws(()=>inv.structuralPan518XmlCheck(xml,doc),/PAN518_XML_EXTERNAL_RESOURCE_DENIED/,name);
      // Recomputed xmlSha256 + documentDigest: only the external-resource
      // guard can reject these, not a digest check.
      assert.throws(()=>inv.verifyPan518Document(redigested(doc,xml),binding),/PAN518_XML_EXTERNAL_RESOURCE_DENIED/,name);
    }
    // A same-document fragment href is not an external reference.
    assert.doesNotThrow(()=>inv.structuralPan518XmlCheck(inject(doc.xml,'<a href="#local"/>'),doc));
  }finally{f.close();}
});
test('AC4 archive acknowledgement only counts after re-reading the original bytes',async()=>{
  const f=await prepared();const dir=mkdtempSync(join(process.env.TMPDIR,'pan518-archive-'));
  try{
    const doc=legacyInvoice({root:f.root,owner,shipmentId:'SH-01',issueDate:'2026-06-30'}).document;
    const ref='synthetic:arch-01.xml';writeFileSync(join(dir,ref),doc.xml);
    const retrieve=r=>readFileSync(join(dir,r));
    const ack={acknowledgementId:'synthetic:ack-01',archiveReference:ref,storeId:'SYN-ARCHIVE-01',storedSha256:sha(doc.xml),confirmedAt:'2026-06-30T13:00:00Z'};
    assert.throws(()=>inv.confirmPan518Archive({root:f.root,owner,businessKey:doc.businessKey,acknowledgement:{...ack,storedSha256:'e'.repeat(64)},retrieve}),/PAN518_ARCHIVE_ORIGINAL_READBACK_DENIED/);
    assert.throws(()=>inv.confirmPan518Archive({root:f.root,owner,businessKey:doc.businessKey,acknowledgement:ack,retrieve:()=>Buffer.from('<Invoice/>')}),/PAN518_ARCHIVE_ORIGINAL_READBACK_DENIED/);
    assert.throws(()=>inv.confirmPan518Archive({root:f.root,owner,businessKey:doc.businessKey,acknowledgement:ack}),/PAN518_ARCHIVE_READBACK_REQUIRED_DENIED/);
    assert.equal(inv.confirmPan518Archive({root:f.root,owner,businessKey:doc.businessKey,acknowledgement:ack,retrieve}).outcome,'ARCHIVE_CONFIRMED');
    const readback=inv.readPan518Outgoing({root:f.root});assert.equal(readback.documents[0].archiveConfirmed,true);assert.equal(readback.documents[0].archiveStatus,'CONFIRMED_READBACK');
  }finally{f.close();rmSync(dir,{recursive:true,force:true});}
});
test('Legacy pins cannot initialize or issue new documents',async()=>{
  const f=await prepared();try{
    const args={root:f.root,owner,shipmentId:'SH-01',quantity:1,issueDate:'2026-07-01'};
    assert.throws(()=>inv.initializePan518Outgoing({...args,bundle:makeBundle(),archiveStoreId:'LOCAL-ORIGINALS'}),/LEGACY_READ_ONLY/);
    assert.throws(()=>inv.issuePan518Invoice(args),/LEGACY_READ_ONLY/);
    assert.equal(inv.readPan518Outgoing(args).documents.length,0);
    const invoice=legacyInvoice(args).document;
    assert.throws(()=>inv.issuePan518Credit({...args,invoiceDocumentNumber:invoice.documentNumber,reason:'Synthetic correction'}),/LEGACY_READ_ONLY/);
    assert.equal(inv.readPan518Outgoing(args).documents.length,1);
  }finally{f.close();}
});
if(process.env.PAN518_KOSIT_HOME)test('KoSIT: validate both stored originals; no bypass, no duplicate, rollback on failure',async()=>{
  const f=await prepared({kosit:true}),home=process.env.PAN518_KOSIT_HOME;
  try{
    const args={root:f.root,owner,shipmentId:'SH-01',quantity:8,issueDate:'2026-07-01'};
    delete process.env.PAN518_KOSIT_HOME;
    assert.throws(()=>inv.issuePan518Invoice(args),/PAN518_KOSIT_HOME_REQUIRED/);
    assert.equal(inv.readPan518Outgoing(args).documents.length,0);
    process.env.PAN518_KOSIT_HOME=home;
    const {document,validation}=inv.issuePan518Invoice(args);
    assert.equal(validation.xmlSha256,sha(document.xml));
    assert.equal(inv.issuePan518Invoice(args).outcome,'RECONCILED_NO_DUPLICATE');
    assert.throws(()=>inv.recordPan518ValidatorConfirmation({...args,businessKey:document.businessKey,confirmation:validation}),/CALLER_CONFIRMATION_DENIED/);
    const credit=inv.issuePan518Credit({...args,invoiceDocumentNumber:document.documentNumber,quantity:1,issueDate:'2026-07-05',reason:'Synthetic correction'});
    assert.ok(credit.document.totals.taxMinor<0);
    const rb=inv.readPan518Outgoing(args);
    assert.equal(rb.validatorConfirmations.length,2);
    for(const [i,d] of rb.documents.entries()){
      assert.equal(d.validatorStatus,'VALIDATED_KOSIT');
      assert.equal(rb.validatorConfirmations[i].xmlSha256,sha(d.xml));
      assert.equal(d.archiveConfirmed,false);
      const acknowledgement={storeId:'LOCAL-ORIGINALS',archiveReference:d.xmlSha256+'.xml',storedSha256:d.xmlSha256,
        acknowledgementId:'synthetic:'+d.xmlSha256,confirmedAt:'2026-07-06T00:00:00Z'};
      assert.throws(()=>inv.confirmPan518Archive({...args,businessKey:d.businessKey,acknowledgement,retrieve:()=>Buffer.from(d.xml)},true),/INTERNAL_ARCHIVE_REQUIRED/);
      assert.equal(inv.readPan518Outgoing(args).documents[i].archiveConfirmed,false);
      const directory=mkdtempSync(join(f.root,'originals-'));
      const opts={...args,businessKey:d.businessKey,directory};
      assert.equal(inv.archivePan518Original(opts).outcome,'ARCHIVE_CONFIRMED');
      assert.equal(inv.archivePan518Original(opts).outcome,'RECONCILED_SAME_ARCHIVE_ACK');
      writeFileSync(join(directory,d.xmlSha256+'.xml'),'wrong');
      assert.throws(()=>inv.archivePan518Original(opts),/ARCHIVE_ORIGINAL_READBACK_DENIED/);
    }
  }finally{process.env.PAN518_KOSIT_HOME=home;f.close();}
});
