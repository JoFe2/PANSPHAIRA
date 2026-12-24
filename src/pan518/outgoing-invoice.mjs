// P04 outgoing invoice / credit note from confirmed (PAN517) fulfilment.
// Local synthetic only. Amounts are decimal minor units (BigInt), never floats.
// No legal/XRechnung conformance is claimed locally: issuance requires the
// explicitly pinned XRechnung 3.0 bundle, and VALIDATED / ARCHIVED status
// require separate, read-back external validator / archive evidence.
import {createHash} from 'node:crypto';
import {readFileSync,openSync,fstatSync,closeSync,constants} from 'node:fs';
import {join} from 'node:path';
import {acquireLocalJournalOwner} from '../../demo/runtime/local-journal-owner.mjs';
import {openNative,transaction,canonicalJson,digest,exact,fail,guardsMatch} from '../pan473/scope-profile.mjs';
import {readPan515TradeState} from '../pan515/trade-state.mjs';

export const PAN518_PROFILE_V1='pansphaira.pan518/outgoing-invoice/v1';
export const PAN518_XRECHNUNG_PROFILE_ID='XRECHNUNG-3.0';
export const PAN518_XRECHNUNG_PROFILE_VERSION='3.0';
// Authoritative LOCAL pins for the synthetic test bundle only. A bundle
// whose validator or runtime differs from these exact values is rejected
// even when every digest was recomputed from the forged values: digest
// self-consistency alone proves nothing. These are NOT an official
// XRechnung release, validator or runtime; the official 3.0 release and a
// real validator remain external open duties (see architecture doc).
export const PAN518_PINNED_VALIDATOR=Object.freeze({id:'synthetic:xrechnung-validator',version:'1.0.0-synthetic-pin',digest:'a'.repeat(64)});
export const PAN518_PINNED_RUNTIME_DIGEST='b'.repeat(64);

import {execFileSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';

// KoSIT XRechnung 3.0.2 summer bundle, Linux x64 OpenJDK 21.0.13+2.
const jarHash='799e64befca97d4080e03608c80b85dd5a5ecc5f4ae4f35d1116ec2855b9a7c9';
const configHash='2530cd107c414511c5d0462ec10f886910395abfca820db82e83d70bf01221a8';
const runtimePins={
  'bin/java':'8fa62e1fd852e1b127dd3298ef276cb7ee12ad9d07f6c311dae1ae28ce896a5b',
  'lib/modules':'7f55ba755905f633d36a2697938318dbfb9084bcf532e945b78ae6c9e71ac07a',
  'lib/server/libjvm.so':'a31b192030b49e0bcb90bcbeec1ad5d5a2c1822b2df305b0ae6a13b8aaad2c55'
};
const kosit={id:'KoSIT-XRechnung-3.0.2-20260831',version:'1.6.3',digest:digest({jarHash,configHash})};
const strict=b=>b.bundle.validator.id===kosit.id;
export function pan518KositBundle(){
  const tax={schemaVersion:'pansphaira.pan518/tax-config/v1',currency:'EUR',vatRateBps:1900,rounding:'HALF_UP'};
  const core={schemaVersion:'pansphaira.pan518/xrechnung-bundle/v1',profileId:PAN518_XRECHNUNG_PROFILE_ID,
    profileVersion:'3.0',validator:{...kosit},runtimeDigest:digest(runtimePins),taxConfig:{...tax,configDigest:digest(tax)}};
  return {...core,bundleDigest:digest(core)};
}
function runKosit(doc,b){
  const home=process.env.PAN518_KOSIT_HOME;
  if(!home)fail('PAN518_KOSIT_HOME_REQUIRED');
  const javaHome=resolve(home,'runtime/usr/lib/jvm/java-21-openjdk-amd64');
  for(const [path,pin] of Object.entries(runtimePins)){
    if(sha256(readFileSync(join(javaHome,path)))!==pin)fail('PAN518_RUNTIME_PIN_MISMATCH_DENIED');
  }
  const dir=mkdtempSync(join(tmpdir(),'invoice-'));
  try{
    const options={cwd:dir,env:{LANG:'C.UTF-8',HOME:dir,PATH:'/usr/bin:/bin'},timeout:30000,maxBuffer:16000000,stdio:['ignore','pipe','pipe']};
    const unpack=(name,pin,target)=>{
      const bytes=execFileSync('/usr/bin/unzip',['-p',resolve(home,'bundle.zip'),name],options);
      if(sha256(bytes)!==pin)fail('PAN518_KOSIT_COMPONENT_DENIED');
      writeFileSync(join(dir,target),bytes,{flag:'wx'});
    };
    unpack('validator-1.6.3-standalone.jar',jarHash,'validator.jar');
    unpack('xrechnung-3.0.2-validator-configuration-2026-08-31.zip',configHash,'config.zip');
    execFileSync('/usr/bin/unzip',['-q','config.zip','-d','cfg'],options);
    writeFileSync(join(dir,'invoice.xml'),doc.xml,{flag:'wx'});
    const output=execFileSync(join(javaHome,'bin/java'),['-Djava.io.tmpdir='+dir,'-jar','validator.jar','-s','cfg/scenarios.xml','-r','cfg','-o',dir,'invoice.xml'],options);
    if(!/Acceptable:\s+1\s+Rejected:\s+0/.test(output.toString()))fail('PAN518_KOSIT_REJECTED');
    const report=readFileSync(join(dir,'invoice-report.xml'));
    const scenario='EN16931 XRechnung (UBL '+(doc.kind==='INVOICE'?'Invoice':'CreditNote')+')';
    execFileSync('/usr/bin/python3',['-I','-c',`import sys,base64,xml.etree.ElementTree as ET
r=ET.fromstring(sys.stdin.buffer.read())
n={'v':'http://www.xoev.de/de/validator/varl/1','s':'http://www.xoev.de/de/validator/framework/1/scenarios'}
h=r.find('v:documentIdentification/v:documentHash',n)
if not (h.findtext('v:hashAlgorithm',namespaces=n)=='SHA-256' and
 base64.b64decode(h.findtext('v:hashValue',namespaces=n),validate=True).hex()==sys.argv[1] and
 r.findtext('v:scenarioMatched/s:scenario/s:name',namespaces=n)==sys.argv[2] and
 len(r.findall('v:assessment/v:accept',n))==1 and not r.findall('v:assessment/v:reject',n)):sys.exit(1)`,doc.xmlSha256,scenario],{...options,input:report,stdio:'pipe'});
    return {schemaVersion:'pansphaira.pan518/kosit/v1',revision:doc.revision,businessKey:doc.businessKey,
      documentDigest:doc.documentDigest,xmlSha256:doc.xmlSha256,bundleDigest:b.bundle.bundleDigest,
      validatorId:kosit.id,validatorVersion:kosit.version,validatorDigest:kosit.digest,
      jarHash,configHash,runtimeDigest:b.bundle.runtimeDigest,scenario,reportSha256:sha256(report),
      result:'PASS',confirmedAt:new Date().toISOString().replace(/\.\d{3}Z$/,'Z')};
  }catch{fail('PAN518_KOSIT_EXECUTION_OR_VALIDATION_DENIED');}
  finally{rmSync(dir,{recursive:true,force:true});}
}

const COMMON_SHA='2b76e8537646f727b75b157a3b5529a44b94e2e8ee551b5fcef9f5d3bd3c8160';
const OWNER='LOCAL_SYNTHETIC_OWNER';
const GUARDS=['pan518_binding','pan518_documents','pan518_archive','pan518_validator'].flatMap(t=>['UPDATE','DELETE'].map(a=>({name:`${t}_${a.toLowerCase()}_immutable`,sql:`CREATE TRIGGER ${t}_${a.toLowerCase()}_immutable BEFORE ${a} ON ${t} BEGIN SELECT RAISE(ABORT,'PAN518_HISTORY_IMMUTABLE_DENIED'); END`})));
const token=v=>typeof v==='string'&&/^(?:synthetic:[a-z0-9-]{3,64}|[A-Z]{2,8}-[0-9]{2})$/.test(v);
const hex=v=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
const sha256=buf=>createHash('sha256').update(buf).digest('hex');
const dateOk=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const tsOk=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(v)&&new Date(v).toISOString().replace('.000Z','Z')===v;

function common(){const raw=readFileSync(new URL('../../contracts/trade/common-trade-01-v1.json',import.meta.url));if(sha256(raw)!==COMMON_SHA)fail('PAN518_COMMON_SOURCE_BYTES_DENIED');return JSON.parse(raw);}
function trade(root){const t=readPan515TradeState({root});if(t.binding.caseId!=='COMMON-TRADE-01')fail('PAN518_COMMON_TRADE_SCOPE_REQUIRED_DENIED');return t;}

export function verifyPan518Bundle(bundle){
  if(!exact(bundle,['schemaVersion','profileId','profileVersion','validator','taxConfig','runtimeDigest','bundleDigest'])
    ||bundle.schemaVersion!=='pansphaira.pan518/xrechnung-bundle/v1'
    ||bundle.profileId!==PAN518_XRECHNUNG_PROFILE_ID||bundle.profileVersion!==PAN518_XRECHNUNG_PROFILE_VERSION
    ||!hex(bundle.runtimeDigest)||!hex(bundle.bundleDigest))fail('PAN518_XRECHNUNG_30_BUNDLE_REQUIRED_DENIED');
  const v=bundle.validator;
  if(!exact(v,['id','version','digest'])||typeof v.id!=='string'||!v.id.length||typeof v.version!=='string'||!v.version.length||!hex(v.digest))fail('PAN518_VALIDATOR_PIN_REQUIRED_DENIED');
  if(v.id===kosit.id){
    if(canonicalJson(bundle)!==canonicalJson(pan518KositBundle()))fail('PAN518_KOSIT_BUNDLE_DENIED');
    return bundle;
  }
  // Exact pin, not shape/self-consistency: a re-digested forged validator
  // (different id, version or digest) must fail here.
  if(v.id!==PAN518_PINNED_VALIDATOR.id||v.version!==PAN518_PINNED_VALIDATOR.version||v.digest!==PAN518_PINNED_VALIDATOR.digest)fail('PAN518_VALIDATOR_PIN_MISMATCH_DENIED');
  if(bundle.runtimeDigest!==PAN518_PINNED_RUNTIME_DIGEST)fail('PAN518_RUNTIME_PIN_MISMATCH_DENIED');
  const c=bundle.taxConfig;
  if(!exact(c,['schemaVersion','currency','vatRateBps','rounding','configDigest'])||c.schemaVersion!=='pansphaira.pan518/tax-config/v1'
    ||typeof c.currency!=='string'||!Number.isSafeInteger(c.vatRateBps)||c.vatRateBps<0||c.vatRateBps>10000
    ||c.rounding!=='HALF_UP'||!hex(c.configDigest)||c.configDigest!==digest({schemaVersion:c.schemaVersion,currency:c.currency,vatRateBps:c.vatRateBps,rounding:c.rounding}))
    fail('PAN518_TAX_CONFIG_DENIED');
  const {bundleDigest,...core}=bundle;
  if(digest(core)!==bundleDigest)fail('PAN518_BUNDLE_DIGEST_MISMATCH_DENIED');
  return bundle;
}
// Decimal minor-unit arithmetic. Tax is computed once per document on the
// net base, rounded HALF_UP to the minor unit. Credit notes carry signed
// (negative) totals while line amounts stay absolute.
export function computePan518Amounts({quantity,unitNetMinor,vatRateBps,credit=false}){
  if(!Number.isSafeInteger(quantity)||quantity<1||quantity>1000000||!Number.isSafeInteger(unitNetMinor)||unitNetMinor<0||!Number.isSafeInteger(vatRateBps)||vatRateBps<0||vatRateBps>10000)fail('PAN518_AMOUNT_INPUT_DENIED');
  const net=BigInt(quantity)*BigInt(unitNetMinor);
  const tax=(net*BigInt(vatRateBps)+5000n)/10000n;
  const gross=net+tax;
  const s=v=>credit?-Number(v):Number(v);
  return {netMinor:s(net),taxMinor:s(tax),grossMinor:s(gross),netAbsoluteMinor:Number(net),taxAbsoluteMinor:Number(tax),grossAbsoluteMinor:Number(gross)};
}
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const major=minor=>`${Math.floor(Math.abs(minor)/100)}.${String(Math.abs(minor)%100).padStart(2,'0')}`;
export function buildPan518Xml(doc){
  const credit=doc.kind==='CREDIT_NOTE';
  const root=credit?'CreditNote':'Invoice';
  const lineTag=root+'Line',qtyTag=credit?'CreditedQuantity':'InvoicedQuantity';
  // UBL 381 reverses the positive amount. The internal ledger remains signed.
  const sign=major,percent=(doc.vatRateBps/100).toFixed(2);
  const scope=common().scope;
  // Explicit test-only party profile for COMMON-TRADE-01. Never dispatch.
  function party(id,seller){
    const role=seller?'AccountingSupplierParty':'AccountingCustomerParty';
    const mail=seller?'seller@example.invalid':'buyer@example.invalid';
    return `<cac:${role}><cac:Party>
<cbc:EndpointID schemeID="EM">${mail}</cbc:EndpointID>
<cac:PartyIdentification><cbc:ID>${esc(id)}</cbc:ID></cac:PartyIdentification>
<cac:PostalAddress><cbc:StreetName>Testweg 1</cbc:StreetName><cbc:CityName>Berlin</cbc:CityName><cbc:PostalZone>10115</cbc:PostalZone><cac:Country><cbc:IdentificationCode>DE</cbc:IdentificationCode></cac:Country></cac:PostalAddress>
${seller?'<cac:PartyTaxScheme><cbc:CompanyID>TEST-ONLY-01</cbc:CompanyID><cac:TaxScheme><cbc:ID>FC</cbc:ID></cac:TaxScheme></cac:PartyTaxScheme>':''}
<cac:PartyLegalEntity><cbc:RegistrationName>Test ${esc(id)}</cbc:RegistrationName></cac:PartyLegalEntity>
${seller?`<cac:Contact><cbc:Name>Test</cbc:Name><cbc:Telephone>+49 30 000000</cbc:Telephone><cbc:ElectronicMail>${mail}</cbc:ElectronicMail></cac:Contact>`:''}
</cac:Party></cac:${role}>`;
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<${root} xmlns="urn:oasis:names:specification:ubl:schema:xsd:${root}-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2">
<cbc:CustomizationID>urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0</cbc:CustomizationID>
<cbc:ProfileID>urn:fdc:peppol.eu:2017:poacc:billing:01:1.0</cbc:ProfileID>
<cbc:ID>${esc(doc.documentNumber)}</cbc:ID><cbc:IssueDate>${doc.issueDate}</cbc:IssueDate>
<cbc:${root}TypeCode>${credit?'381':'380'}</cbc:${root}TypeCode>
<cbc:DocumentCurrencyCode>${doc.currency}</cbc:DocumentCurrencyCode>
<cbc:BuyerReference>${esc(scope.tenant_id)}</cbc:BuyerReference>
<cac:OrderReference><cbc:ID>NA</cbc:ID><cbc:SalesOrderID>${esc(doc.source.orderId)}</cbc:SalesOrderID></cac:OrderReference>
${credit?`<cac:BillingReference><cac:InvoiceDocumentReference><cbc:ID>${esc(doc.correctionOf[0])}</cbc:ID></cac:InvoiceDocumentReference></cac:BillingReference>`:''}
<cac:DespatchDocumentReference><cbc:ID>${esc(doc.source.shipmentId)}</cbc:ID></cac:DespatchDocumentReference>
${party(scope.entity_id,true)}${party(scope.tenant_id,false)}
<cac:PaymentMeans><cbc:PaymentMeansCode>10</cbc:PaymentMeansCode></cac:PaymentMeans>
<cac:PaymentTerms><cbc:Note>Testbeleg, keine Zahlung</cbc:Note></cac:PaymentTerms>
`
   +`<cac:TaxTotal><cbc:TaxAmount currencyID="${doc.currency}">${sign(doc.totals.taxMinor)}</cbc:TaxAmount><cac:TaxSubtotal><cbc:TaxableAmount currencyID="${doc.currency}">${sign(doc.totals.netMinor)}</cbc:TaxableAmount><cbc:TaxAmount currencyID="${doc.currency}">${sign(doc.totals.taxMinor)}</cbc:TaxAmount><cac:TaxCategory><cbc:ID>S</cbc:ID><cbc:Percent>${percent}</cbc:Percent><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:TaxCategory></cac:TaxSubtotal></cac:TaxTotal>\n`
   +`<cac:LegalMonetaryTotal><cbc:LineExtensionAmount currencyID="${doc.currency}">${sign(doc.line.netMinor)}</cbc:LineExtensionAmount><cbc:TaxExclusiveAmount currencyID="${doc.currency}">${sign(doc.totals.netMinor)}</cbc:TaxExclusiveAmount><cbc:TaxInclusiveAmount currencyID="${doc.currency}">${sign(doc.totals.grossMinor)}</cbc:TaxInclusiveAmount><cbc:PayableAmount currencyID="${doc.currency}">${sign(doc.totals.grossMinor)}</cbc:PayableAmount></cac:LegalMonetaryTotal>\n`
   +`<cac:${lineTag}><cbc:ID>${esc(doc.lineId)}</cbc:ID><cbc:${qtyTag} unitCode="C62">${doc.quantity}</cbc:${qtyTag}><cbc:LineExtensionAmount currencyID="${doc.currency}">${sign(doc.line.netMinor)}</cbc:LineExtensionAmount><cac:Item><cbc:Name>${esc(doc.source.articleId)}</cbc:Name><cac:SellersItemIdentification><cbc:ID>${esc(doc.source.articleId)}</cbc:ID></cac:SellersItemIdentification><cac:ClassifiedTaxCategory><cbc:ID>S</cbc:ID><cbc:Percent>${percent}</cbc:Percent><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:ClassifiedTaxCategory></cac:Item><cac:Price><cbc:PriceAmount currencyID="${doc.currency}">${sign(doc.line.unitNetMinor)}</cbc:PriceAmount></cac:Price></cac:${lineTag}>\n</${root}>\n`;
}
export function structuralPan518XmlCheck(xml,doc){
  if(typeof xml!=='string'||xml.length<1||xml.length>1000000)fail('PAN518_XML_SHAPE_DENIED');
  // External-resolution triggers, not just DOCTYPE/href-http: any
  // schemaLocation / noNamespaceSchemaLocation (attribute or element, any
  // prefix), schema import/include elements, xml:base, and any href that
  // is not a same-document fragment (covers xml-stylesheet PIs, XInclude,
  // protocol-relative //host and ftp:/data:/file: URIs). Namespace
  // declarations (xmlns=...) are identifiers, not fetched resources, and
  // are therefore deliberately not banned. The generated UBL contains
  // none of the banned constructs.
  if(/<!DOCTYPE|<!ENTITY|<!ELEMENT|<!ATTLIST|<!NOTATION|\bSYSTEM\b|\bPUBLIC\b|schemaLocation|noNamespaceSchemaLocation|<(?:[A-Za-z_][\w.-]*:)?(?:import|include)\b|\bxml:base\s*=|href\s*=\s*["'](?!#)/i.test(xml))fail('PAN518_XML_EXTERNAL_RESOURCE_DENIED');
  const ubl=xml.includes('xrechnung_3.0');
  if(!ubl&&!xml.includes('xrechnung:3.0')||!/<(?:Invoice|CreditNote)\b/.test(xml))fail('PAN518_XML_PROFILE_DENIED');
  if((xml.match(/<cbc:ID>/g)||[]).length<1)fail('PAN518_XML_ID_REQUIRED_DENIED');
  for(const el of ['AccountingSupplierParty','AccountingCustomerParty','TaxTotal','TaxSubtotal','PaymentMeans','LegalMonetaryTotal','DocumentCurrencyCode','TaxScheme'])
    if(!xml.includes(`<cac:${el}>`)&&!xml.includes(`<cbc:${el}>`))fail('PAN518_XML_STRUCTURE_REQUIRED_DENIED');
  if(!/<cac:(?:InvoiceLine|CreditNoteLine)>/.test(xml))fail('PAN518_XML_LINE_REQUIRED_DENIED');
  if(doc){
    const sign=v=>(!ubl&&v<0?'-':'')+major(v);
    const credit=doc.kind==='CREDIT_NOTE';
    // Every occurrence, not existence: a duplicated element (e.g. the two
    // TaxAmount nodes) must carry the recomputed value in ALL positions.
    const values=(re)=>[...xml.matchAll(re)].map(m=>m.slice(1));
    const money=(name,expected,count)=>{const got=values(new RegExp(`<cbc:${name} currencyID="([^"]+)">([^<]*)</cbc:${name}>`,'g'));
      if(got.length!==count||got.some(([cur,val])=>cur!==doc.currency||val!==sign(expected)))fail('PAN518_XML_AMOUNT_MISMATCH_DENIED');};
    const plain=(name,expected,count)=>{const got=values(new RegExp(`<cbc:${name}>([^<]*)</cbc:${name}>`,'g'));
      if(got.length!==count||got.some(([val])=>val!==expected))fail('PAN518_XML_AMOUNT_MISMATCH_DENIED');};
    // Amounts: line amount appears in the line and in LegalMonetaryTotal,
    // tax in TaxTotal and in its TaxSubtotal; all must match exactly.
    money('LineExtensionAmount',doc.line.netMinor,2);
    money('TaxAmount',doc.totals.taxMinor,2);
    money('TaxableAmount',doc.totals.netMinor,1);
    money('TaxExclusiveAmount',doc.totals.netMinor,1);
    money('TaxInclusiveAmount',doc.totals.grossMinor,1);
    money('PayableAmount',doc.totals.grossMinor,1);
    money('PriceAmount',doc.line.unitNetMinor,1);
    // No foreign currency anywhere in the document.
    if(values(/currencyID="([^"]+)"/g).some(([cur])=>cur!==doc.currency))fail('PAN518_XML_AMOUNT_MISMATCH_DENIED');
    plain('Percent',(doc.vatRateBps/100).toFixed(2),2);
    // Quantity: exactly one, on the kind-correct tag, with unitCode C62.
    const qty=values(/<cbc:(InvoicedQuantity|CreditedQuantity) unitCode="([^"]+)">([^<]*)<\/cbc:\1>/g);
    if(qty.length!==1||qty[0][0]!==(credit?'CreditedQuantity':'InvoicedQuantity')||qty[0][1]!=='C62'||qty[0][2]!==String(doc.quantity))fail('PAN518_XML_AMOUNT_MISMATCH_DENIED');
    // Identifiers / header, each exactly once (except tax category codes).
    const ids=values(/<cbc:ID>([^<]*)<\/cbc:ID>/g).map(([v])=>v);
    const countOf=v=>ids.filter(x=>x===v).length;
    if(countOf(doc.documentNumber)!==1||countOf(doc.lineId)!==1||countOf(doc.source?.articleId)!==1||countOf(doc.source?.shipmentId)!==1
      ||countOf('S')!==2||countOf('VAT')!==2)fail('PAN518_XML_AMOUNT_MISMATCH_DENIED');
    plain('IssueDate',doc.issueDate,1);
    plain('DocumentCurrencyCode',doc.currency,1);
    plain('SalesOrderID',doc.source?.orderId,1);
    if((xml.match(/<cac:InvoiceLine>/g)||[]).length!==(credit?0:1)||(xml.match(/<cac:CreditNoteLine>/g)||[]).length!==(credit?1:0))fail('PAN518_XML_AMOUNT_MISMATCH_DENIED');
    if(ubl){
      return true;
    }
    if(credit){
      if((xml.match(/<cbc:InvoiceDocumentReference>/g)||[]).length!==1||!xml.includes(`<cbc:InvoiceDocumentReference>${esc(doc.correctionOf[0])}</cbc:InvoiceDocumentReference>`))fail('PAN518_XML_AMOUNT_MISMATCH_DENIED');
    }else if(xml.includes('<cbc:InvoiceDocumentReference>'))fail('PAN518_XML_AMOUNT_MISMATCH_DENIED');
    // Parties: only the pinned common-trade identifiers, supplier/customer.
    const scope=common().scope;
    if(!xml.includes(`<cac:AccountingSupplierParty><cac:Party><cac:PartyIdentification><cbc:ID>${esc(scope.entity_id)}</cbc:ID>`))fail('PAN518_XML_AMOUNT_MISMATCH_DENIED');
    if(!xml.includes(`<cac:AccountingCustomerParty><cac:Party><cac:PartyIdentification><cbc:ID>${esc(scope.tenant_id)}</cbc:ID>`))fail('PAN518_XML_AMOUNT_MISMATCH_DENIED');
  }
  return true;
}
// Independent recomputation: every stored amount must re-derive from
// quantity * the PINNED contract unit price and the PINNED bundle tax
// config -- never from the document's own vatRateBps / unitNetMinor.
// A self-consistent, re-digested document with a wrong rate or price
// therefore fails here, as does a 1-cent drift.
export function verifyPan518Document(doc,binding){
  if(!binding?.bundle)fail('PAN518_BINDING_BUNDLE_DENIED');
  verifyPan518Bundle(binding.bundle); // profile 3.0, tax-config + bundle digests
  if(doc.bundleDigest!==binding.bundle.bundleDigest||doc.taxConfigDigest!==binding.bundle.taxConfig.configDigest)fail('PAN518_DOCUMENT_BUNDLE_DRIFT_DENIED');
  if(doc.currency!==binding.bundle.taxConfig.currency||doc.currency!==common().scope.currency)fail('PAN518_CURRENCY_MIX_DENIED');
  if(doc.vatRateBps!==binding.bundle.taxConfig.vatRateBps)fail('PAN518_DOCUMENT_TAX_CONFIG_DENIED');
  const pinnedUnit=common().sales_order.unit_net_minor;
  if(!Number.isSafeInteger(pinnedUnit)||pinnedUnit<0||doc.line?.unitNetMinor!==pinnedUnit)fail('PAN518_PINNED_UNIT_PRICE_DENIED');
  const exp=computePan518Amounts({quantity:doc.quantity,unitNetMinor:pinnedUnit,vatRateBps:binding.bundle.taxConfig.vatRateBps,credit:doc.kind==='CREDIT_NOTE'});
  if(doc.line.netMinor!==exp.netMinor||doc.totals.netMinor!==exp.netMinor||doc.totals.taxMinor!==exp.taxMinor||doc.totals.grossMinor!==exp.grossMinor)fail('PAN518_AMOUNT_RECOMPUTATION_DENIED');
  if(doc.totals.grossMinor!==doc.totals.netMinor+doc.totals.taxMinor)fail('PAN518_TOTAL_IDENTITY_DENIED');
  if(doc.kind==='CREDIT_NOTE'){
    if(!Array.isArray(doc.correctionOf)||doc.correctionOf.length!==3||typeof doc.correctionOf[0]!=='string'||!doc.correctionOf[0].length||doc.correctionOf[1]!==doc.lineId||!hex(doc.correctionOf[2]))fail('PAN518_CREDIT_CORRECTION_REFERENCE_REQUIRED_DENIED');
    if(doc.line.netMinor>=0||doc.totals.netMinor>=0)fail('PAN518_CREDIT_SIGN_DENIED');
  }else if(doc.line.netMinor<=0||doc.totals.netMinor<=0)fail('PAN518_INVOICE_SIGN_DENIED');
  const {documentDigest,...core}=doc;
  if(!hex(documentDigest)||documentDigest!==digest(core))fail('PAN518_DOCUMENT_DIGEST_DENIED');
  structuralPan518XmlCheck(doc.xml,doc);
  if((strict(binding)||doc.xml.includes('xrechnung_3.0'))&&doc.xml!==buildPan518Xml(doc))fail('PAN518_XML_AMOUNT_MISMATCH_DENIED');
  if(sha256(doc.xml)!==doc.xmlSha256)fail('PAN518_XML_DIGEST_DENIED');
  return doc;
}
function bindingOf(db){
  if(!guardsMatch(db,GUARDS))fail('PAN518_HISTORY_GUARDS_REQUIRED_DENIED');
  const row=db.prepare('SELECT record FROM pan518_binding WHERE id=1').get();if(!row)fail('PAN518_BINDING_REQUIRED_DENIED');
  const b=JSON.parse(row.record);verifyPan518Bundle(b.bundle);
  if(b.tradeBindingDigest!==digest(tradeBindingOnly(db)))fail('PAN518_TRADE_BINDING_DRIFT_DENIED');
  return b;
}
function tradeBindingOnly(db){ // re-derive via readback; used only as a digest anchor, state read separately
  return JSON.parse(db.prepare('SELECT binding FROM pan515_binding WHERE id=1').get().binding);
}
function documents(db,b){
  const rows=db.prepare('SELECT revision,business_key,record FROM pan518_documents ORDER BY revision LIMIT 129').all();if(rows.length>128)fail('PAN518_HISTORY_BOUND_DENIED');
  return rows.map((r,i)=>{const d=JSON.parse(r.record);if(r.revision!==i+1||d.revision!==r.revision||r.business_key!==d.businessKey)fail('PAN518_DOCUMENT_READBACK_DENIED');verifyPan518Document(d,b);return d;});
}
function archiveRecords(db,b,docs){
  const rows=db.prepare('SELECT revision,document_key,record FROM pan518_archive ORDER BY revision LIMIT 129').all();if(rows.length>128)fail('PAN518_ARCHIVE_HISTORY_BOUND_DENIED');
  return rows.map((r,i)=>{const a=JSON.parse(r.record),d=docs.find(x=>x.businessKey===r.document_key);if(r.revision!==i+1||a.revision!==r.revision||!d||a.documentDigest!==d.documentDigest||a.xmlSha256!==d.xmlSha256||a.storeId!==b.archiveStoreId||!hex(a.storedSha256)||a.storedSha256!==d.xmlSha256)fail('PAN518_ARCHIVE_READBACK_DENIED');return a;});
}
function validatorRecords(db,b,docs){
  const rows=db.prepare('SELECT revision,document_key,record FROM pan518_validator ORDER BY revision LIMIT 129').all();if(rows.length>128)fail('PAN518_VALIDATOR_HISTORY_BOUND_DENIED');
  if(strict(b)&&rows.length!==docs.length)fail('PAN518_KOSIT_HISTORY_DENIED');
  return rows.map((r,i)=>{const v=JSON.parse(r.record),d=docs.find(x=>x.businessKey===r.document_key);
    if(r.revision!==i+1||v.revision!==r.revision||!d||v.businessKey!==r.document_key||v.documentDigest!==d.documentDigest||v.xmlSha256!==d.xmlSha256||v.bundleDigest!==b.bundle.bundleDigest||v.validatorId!==b.bundle.validator.id||v.validatorVersion!==b.bundle.validator.version||v.validatorDigest!==b.bundle.validator.digest||v.result!=='PASS'||!tsOk(v.confirmedAt))fail('PAN518_VALIDATOR_READBACK_DENIED');
    if(strict(b)&&(v.schemaVersion!=='pansphaira.pan518/kosit/v1'||v.jarHash!==jarHash||v.configHash!==configHash||v.runtimeDigest!==b.bundle.runtimeDigest||!hex(v.reportSha256)||v.revision!==d.revision))fail('PAN518_KOSIT_HISTORY_DENIED');
    return v;});
}
export function initializePan518Outgoing({root,owner,bundle=pan518KositBundle(),archiveStoreId}){
  if(owner!==OWNER)fail('PAN518_LOCAL_SYNTHETIC_OWNER_REQUIRED_DENIED');
  verifyPan518Bundle(bundle);
  if(!strict({bundle}))fail('PAN518_LEGACY_READ_ONLY');
  if(archiveStoreId!=='LOCAL-ORIGINALS')fail('PAN518_LOCAL_ARCHIVE_REQUIRED');
  if(typeof archiveStoreId!=='string'||!archiveStoreId.length||archiveStoreId.length>64)fail('PAN518_ARCHIVE_STORE_ID_REQUIRED_DENIED');
  const t=trade(root);
  if(bundle.taxConfig.currency!==common().scope.currency)fail('PAN518_CURRENCY_MIX_DENIED');
  const lease=acquireLocalJournalOwner(join(root,'pan453-owned-v2'));let db;
  try{db=openNative(root,'target',false);return transaction(db,()=>{
    if(db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('pan518_binding','pan518_documents','pan518_archive','pan518_validator')").all().length)fail('PAN518_EXISTING_ADOPTION_DENIED');
    const record={schemaVersion:PAN518_PROFILE_V1,leadingStore:'PAN472_TARGET_SQLITE',tradeBindingDigest:digest(t.binding),currency:common().scope.currency,archiveStoreId,bundle,qualification:{scope:'LOCAL_SYNTHETIC_ONLY',externalValidatorConfirmed:false,fiscalArchiveQualified:false,legalConformanceClaimed:false},authority:{productivePostingAuthorized:false,paymentDispatchAuthorized:false}};
    db.exec('CREATE TABLE pan518_binding(id INTEGER PRIMARY KEY CHECK(id=1),record TEXT NOT NULL);CREATE TABLE pan518_documents(revision INTEGER PRIMARY KEY,business_key TEXT UNIQUE NOT NULL,record TEXT NOT NULL);CREATE TABLE pan518_archive(revision INTEGER PRIMARY KEY,document_key TEXT NOT NULL,record TEXT NOT NULL);CREATE TABLE pan518_validator(revision INTEGER PRIMARY KEY,document_key TEXT NOT NULL,record TEXT NOT NULL);');
    db.prepare('INSERT INTO pan518_binding VALUES(1,?)').run(canonicalJson(record));
    for(const g of GUARDS)db.exec(g.sql);
    return {outcome:'PAN518_INITIALIZED',binding:record};
  });}finally{db?.close();lease.release();}
}
function businessKeyFor({kind,shipmentId,lineId,quantity,issueDate,correctionOf=null}){return digest({kind,shipmentId,lineId,quantity,issueDate,correctionOf});}
function makeDocument({b,docs,kind,shipmentId,quantity,issueDate,correctionOf,source}){
  const c=common(),unit=c.sales_order.unit_net_minor;
  if(quantity!==undefined&&(!Number.isSafeInteger(quantity)||quantity<1))fail('PAN518_QUANTITY_REQUIRED_DENIED');
  const amounts=computePan518Amounts({quantity,unitNetMinor:unit,vatRateBps:b.bundle.taxConfig.vatRateBps,credit:kind==='CREDIT_NOTE'});
  const revision=docs.length+1,documentNumber=`RE-${issueDate.slice(0,4)}-${String(revision).padStart(4,'0')}`;
  const businessKey=businessKeyFor({kind,shipmentId,lineId:source.lineId,quantity,issueDate,correctionOf:correctionOf??null});
  const base={schemaVersion:'pansphaira.pan518/document/v1',revision,businessKey,kind,documentNumber,issueDate,currency:b.currency,
    quantity,lineId:source.lineId,shipmentId,vatRateBps:b.bundle.taxConfig.vatRateBps,
    line:{unitNetMinor:unit,netMinor:amounts.netMinor},totals:{netMinor:amounts.netMinor,taxMinor:amounts.taxMinor,grossMinor:amounts.grossMinor},
    source:{orderId:source.orderId,lineId:source.lineId,articleId:source.articleId,shipmentId:source.shipmentId,commonSha256:COMMON_SHA},
    bundleDigest:b.bundle.bundleDigest,taxConfigDigest:b.bundle.taxConfig.configDigest,
    correctionOf:correctionOf??null,validatorStatus:'UNVALIDATED',archiveStatus:'UNARCHIVED'};
  base.xml=buildPan518Xml(base);base.xmlSha256=sha256(base.xml);
  const {documentDigest:_unused,...core}=base; // base has no documentDigest yet
  base.documentDigest=digest(core);
  return verifyPan518Document(base,b),base;
}
function persist(db,b,doc){
  const existing=db.prepare('SELECT record FROM pan518_documents WHERE business_key=?').get(doc.businessKey);
  if(existing){const old=JSON.parse(existing.record);if(canonicalJson(old)!==canonicalJson(doc))fail('PAN518_DOCUMENT_REPLAY_CONFLICT_DENIED');return {outcome:'RECONCILED_NO_DUPLICATE',document:old};}
  if(!strict(b))fail('PAN518_LEGACY_READ_ONLY');
  const evidence=runKosit(doc,b);
  db.prepare('INSERT INTO pan518_documents VALUES(?,?,?)').run(doc.revision,doc.businessKey,canonicalJson(doc));
  db.prepare('INSERT INTO pan518_validator VALUES(?,?,?)').run(doc.revision,doc.businessKey,canonicalJson(evidence));
  if(validatorRecords(db,b,documents(db,b)).at(-1)?.reportSha256!==evidence.reportSha256)fail('PAN518_KOSIT_READBACK_DENIED');
  if(documents(db,b).at(-1)?.businessKey!==doc.businessKey)fail('PAN518_DOCUMENT_READBACK_DENIED');
  return {outcome:'DOCUMENT_PERSISTED',document:doc,validation:evidence};
}
export function issuePan518Invoice(args){return processInvoice(args,false);}
export function previewPan518Invoice(args){return processInvoice(args,true);}
function processInvoice({root,owner,shipmentId,quantity,issueDate},preview){
  if(owner!==OWNER)fail('PAN518_LOCAL_SYNTHETIC_OWNER_REQUIRED_DENIED');
  if(!token(shipmentId)||!dateOk(issueDate))fail('PAN518_INVOICE_INPUT_DENIED');
  const lease=acquireLocalJournalOwner(join(root,'pan453-owned-v2'));let db;
  try{db=openNative(root,'target',false);return transaction(db,()=>{
    const b=bindingOf(db),t=trade(root),docs=documents(db,b);
    const note=t.fulfilment?.deliveryNotes.find(n=>n.shipmentId===shipmentId);
    if(!note)fail('PAN518_CONFIRMED_FULFILMENT_BASIS_REQUIRED_DENIED');
    if(quantity!==undefined){const prior=docs.find(d=>d.businessKey===businessKeyFor({kind:'INVOICE',shipmentId,lineId:note.lineId,quantity,issueDate}));if(prior)return {outcome:'RECONCILED_NO_DUPLICATE',document:prior};}
    const invoiced=docs.filter(d=>d.kind==='INVOICE'&&d.shipmentId===shipmentId).reduce((s,d)=>s+d.quantity,0);
    const remaining=note.quantity-invoiced;if(remaining<=0)fail('PAN518_ALREADY_FULLY_BILLED_DENIED');
    const qty=quantity??remaining;if(qty>remaining)fail('PAN518_OVERBILLING_DENIED');
    if(Date.parse(issueDate+'T00:00:00Z')<Date.parse(note.effectiveAt))fail('PAN518_INVOICE_PRECEDES_FULFILMENT_DENIED');
    const prior=docs.find(d=>d.businessKey===businessKeyFor({kind:'INVOICE',shipmentId,lineId:note.lineId,quantity:qty,issueDate}));
    if(prior)return {outcome:'RECONCILED_NO_DUPLICATE',document:prior};
    const document=makeDocument({b,docs,kind:'INVOICE',shipmentId,quantity:qty,issueDate,source:{orderId:note.orderId,lineId:note.lineId,articleId:t.binding.articleId,shipmentId}});
    return preview?{outcome:'PREVIEW_ONLY',document}:persist(db,b,document);
  });}finally{db?.close();lease.release();}
}
export function issuePan518Credit(args){return processCredit(args,false);}
export function previewPan518Credit(args){return processCredit(args,true);}
function processCredit({root,owner,invoiceDocumentNumber,quantity,issueDate,reason},preview){
  if(owner!==OWNER)fail('PAN518_LOCAL_SYNTHETIC_OWNER_REQUIRED_DENIED');
  if(typeof invoiceDocumentNumber!=='string'||!invoiceDocumentNumber.length||!dateOk(issueDate)||typeof reason!=='string'||!reason.length||reason.length>120)fail('PAN518_CREDIT_INPUT_DENIED');
  const lease=acquireLocalJournalOwner(join(root,'pan453-owned-v2'));let db;
  try{db=openNative(root,'target',false);return transaction(db,()=>{
    const b=bindingOf(db),docs=documents(db,b);
    const invoice=docs.find(d=>d.kind==='INVOICE'&&d.documentNumber===invoiceDocumentNumber);
    if(!invoice)fail('PAN518_ORIGINAL_INVOICE_REQUIRED_DENIED');
    const credited=docs.filter(d=>d.kind==='CREDIT_NOTE'&&d.correctionOf?.[0]===invoiceDocumentNumber).reduce((s,d)=>s+d.quantity,0);
    const correctionOf=[invoice.documentNumber,invoice.lineId,invoice.documentDigest];
    const prior=docs.find(d=>d.businessKey===businessKeyFor({kind:'CREDIT_NOTE',shipmentId:invoice.shipmentId,lineId:invoice.lineId,quantity,issueDate,correctionOf}));
    if(prior)return {outcome:'RECONCILED_NO_DUPLICATE',document:prior};
    if(!Number.isSafeInteger(quantity)||quantity<1||quantity>invoice.quantity-credited)fail('PAN518_CREDIT_EXCEEDS_INVOICED_DENIED');
    if(Date.parse(issueDate+'T00:00:00Z')<Date.parse(invoice.issueDate+'T00:00:00Z'))fail('PAN518_CREDIT_PRECEDES_INVOICE_DENIED');
    const document=makeDocument({b,docs,kind:'CREDIT_NOTE',shipmentId:invoice.shipmentId,quantity,issueDate,correctionOf,source:invoice.source});
    return preview?{outcome:'PREVIEW_ONLY',document}:persist(db,b,document);
  });}finally{db?.close();lease.release();}
}
export function recordPan518ValidatorConfirmation({root,owner,businessKey,confirmation}){
  if(owner!==OWNER)fail('PAN518_LOCAL_SYNTHETIC_OWNER_REQUIRED_DENIED');
  const lease=acquireLocalJournalOwner(join(root,'pan453-owned-v2'));let db;
  try{db=openNative(root,'target',false);return transaction(db,()=>{
    const b=bindingOf(db),docs=documents(db,b),doc=docs.find(d=>d.businessKey===businessKey);
    if(strict(b))fail('PAN518_KOSIT_CALLER_CONFIRMATION_DENIED');
    if(!doc||!confirmation||!exact(confirmation,['validatorId','validatorVersion','validatorDigest','bundleDigest','runId','result','confirmedAt'])
      ||confirmation.validatorId!==b.bundle.validator.id||confirmation.validatorVersion!==b.bundle.validator.version
      ||confirmation.validatorDigest!==b.bundle.validator.digest||confirmation.bundleDigest!==b.bundle.bundleDigest
      ||!token(confirmation.runId)||confirmation.result!=='PASS'||!tsOk(confirmation.confirmedAt))fail('PAN518_VALIDATOR_CONFIRMATION_BINDING_DENIED');
    const prior=validatorRecords(db,b,docs).filter(v=>v.businessKey===businessKey);
    if(prior.length){
      const same=prior.find(v=>v.runId===confirmation.runId&&v.validatorDigest===confirmation.validatorDigest&&v.confirmedAt===confirmation.confirmedAt);
      if(same)return {outcome:'RECONCILED_NO_DUPLICATE',confirmation:same,document:doc,qualification:{localEvidenceConfirmed:true,externalValidatorConfirmed:false,legalConformanceClaimed:false}};
      fail('PAN518_VALIDATOR_CONFIRMATION_DUPLICATE_DENIED');
    }
    const core={schemaVersion:'pansphaira.pan518/validator-confirmation/v1',revision:validatorRecords(db,b,docs).length+1,businessKey,documentDigest:doc.documentDigest,xmlSha256:doc.xmlSha256,...confirmation};
    db.prepare('INSERT INTO pan518_validator VALUES(?,?,?)').run(core.revision,businessKey,canonicalJson(core));
    if(validatorRecords(db,b,docs).at(-1)?.businessKey!==businessKey)fail('PAN518_VALIDATOR_READBACK_DENIED');
    return {outcome:'VALIDATOR_CONFIRMED_LOCAL_EVIDENCE',confirmation:core,document:doc,qualification:{localEvidenceConfirmed:true,externalValidatorConfirmed:false,legalConformanceClaimed:false}};
  });}finally{db?.close();lease.release();}
}
export function confirmPan518Archive(args){return confirmArchive(args,false);}
function confirmArchive({root,owner,businessKey,acknowledgement,retrieve},internal){
  if(owner!==OWNER)fail('PAN518_LOCAL_SYNTHETIC_OWNER_REQUIRED_DENIED');
  if(typeof retrieve!=='function')fail('PAN518_ARCHIVE_READBACK_REQUIRED_DENIED');
  const lease=acquireLocalJournalOwner(join(root,'pan453-owned-v2'));let db;
  try{db=openNative(root,'target',false);return transaction(db,()=>{
    const b=bindingOf(db),docs=documents(db,b),doc=docs.find(d=>d.businessKey===businessKey);
    if(strict(b)&&!internal)fail('PAN518_INTERNAL_ARCHIVE_REQUIRED');
    if(!doc||!acknowledgement||!exact(acknowledgement,['acknowledgementId','archiveReference','storeId','storedSha256','confirmedAt'])
      ||!token(acknowledgement.acknowledgementId)||typeof acknowledgement.archiveReference!=='string'||!acknowledgement.archiveReference.length
      ||acknowledgement.storeId!==b.archiveStoreId||!hex(acknowledgement.storedSha256)||!tsOk(acknowledgement.confirmedAt))fail('PAN518_ARCHIVE_ACK_BINDING_DENIED');
    const bytes=retrieve(acknowledgement.archiveReference); // must re-read the original, not trust generation/path
    if(!(bytes instanceof Uint8Array)||sha256(bytes)!==acknowledgement.storedSha256||sha256(bytes)!==doc.xmlSha256||Buffer.from(bytes).toString('utf8')!==doc.xml)fail('PAN518_ARCHIVE_ORIGINAL_READBACK_DENIED');
    const prior=archiveRecords(db,b,docs).filter(a=>a.businessKey===businessKey);
    if(prior.some(a=>a.acknowledgementId===acknowledgement.acknowledgementId&&a.storedSha256===acknowledgement.storedSha256))return {outcome:'RECONCILED_SAME_ARCHIVE_ACK',document:doc};
    const core={schemaVersion:'pansphaira.pan518/archive-confirmation/v1',revision:archiveRecords(db,b,docs).length+1,businessKey,documentDigest:doc.documentDigest,xmlSha256:doc.xmlSha256,storeId:b.archiveStoreId,...acknowledgement};
    db.prepare('INSERT INTO pan518_archive VALUES(?,?,?)').run(core.revision,businessKey,canonicalJson(core));
    if(archiveRecords(db,b,docs).at(-1)?.revision!==core.revision)fail('PAN518_ARCHIVE_READBACK_DENIED');
    return {outcome:'ARCHIVE_CONFIRMED',confirmation:core,document:doc};
  });}finally{db?.close();lease.release();}
}
export function readPan518Outgoing({root}){
  const db=openNative(root,'target');
  try{db.exec('BEGIN');const b=bindingOf(db),docs=documents(db,b),arch=archiveRecords(db,b,docs),vals=validatorRecords(db,b,docs);
    const archived=new Set(arch.map(a=>a.businessKey));
    const validated=new Set(vals.map(v=>v.businessKey));
    return {schemaVersion:'pansphaira.pan518/readback/v1',bundleDigest:b.bundle.bundleDigest,taxConfig:b.bundle.taxConfig,
      documents:docs.map(d=>({...d,archiveConfirmed:archived.has(d.businessKey),validatorConfirmed:validated.has(d.businessKey),validatorStatus:validated.has(d.businessKey)?(strict(b)?'VALIDATED_KOSIT':'VALIDATED_LOCAL_EVIDENCE'):'UNVALIDATED',archiveStatus:archived.has(d.businessKey)?'CONFIRMED_READBACK':'UNARCHIVED'})),
      validatorConfirmations:vals,
      qualification:b.qualification,authority:b.authority,readOnly:true};
  }finally{db.close();}
}
// Content-addressed local originals for the synthetic trade flow only.
export function archivePan518Original({root,owner,businessKey,directory}){
  if(owner!==OWNER)fail('PAN518_LOCAL_SYNTHETIC_OWNER_REQUIRED_DENIED');
  const doc=readPan518Outgoing({root}).documents.find(d=>d.businessKey===businessKey);
  if(doc?.validatorStatus!=='VALIDATED_KOSIT')fail('PAN518_KOSIT_REQUIRED');
  const file=doc.xmlSha256+'.xml';
  const path=join(directory,file);
  try{writeFileSync(path,doc.xml,{flag:'wx',mode:0o600,flush:true});}
  catch(err){if(err.code!=='EEXIST')throw err;}
  const acknowledgement={storeId:'LOCAL-ORIGINALS',archiveReference:file,storedSha256:doc.xmlSha256,
    acknowledgementId:'synthetic:'+doc.xmlSha256,confirmedAt:new Date().toISOString().replace(/\.\d{3}Z$/,'Z')};
  return confirmArchive({root,owner,businessKey,acknowledgement,retrieve:ref=>{
    const fd=openSync(join(directory,ref),constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
    try{const info=fstatSync(fd);if(!info.isFile()||info.size!==Buffer.byteLength(doc.xml))fail('PAN518_ARCHIVE_ORIGINAL_READBACK_DENIED');return readFileSync(fd);}
    finally{closeSync(fd);}
  }},true);
}

// Local operator entry point. Use only a prepared synthetic trade store.
import {pathToFileURL} from 'node:url';
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const [action,root,reference,qty,issueDate,...reason]=process.argv.slice(2);
  if(!root||!process.env.PAN518_KOSIT_HOME)fail('PAN518_ROOT_AND_KOSIT_HOME_REQUIRED');
  const opts={root,owner:OWNER};
  if(action==='init')initializePan518Outgoing({...opts,archiveStoreId:'LOCAL-ORIGINALS'});
  const current=readPan518Outgoing(opts);
  if(current.bundleDigest!==pan518KositBundle().bundleDigest)fail('PAN518_KOSIT_BUNDLE_DENIED');
  if(action==='invoice')issuePan518Invoice({...opts,shipmentId:reference,quantity:Number(qty),issueDate});
  else if(action==='credit')issuePan518Credit({...opts,invoiceDocumentNumber:reference,quantity:Number(qty),issueDate,reason:reason.join(' ')});
  else if(action==='archive')archivePan518Original({...opts,businessKey:reference,directory:qty});
  else if(!['init','list'].includes(action))fail('PAN518_UNKNOWN_ACTION');
  console.log(JSON.stringify(readPan518Outgoing(opts),null,2));
}
