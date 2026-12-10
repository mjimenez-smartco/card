import { SPHttpClient, type SPHttpClientResponse } from '@microsoft/sp-http';
import type { ICalcDataSource } from './calcApp';

/*
  Two lists on the site where the web part runs (created on first use if missing):

  CalcPapeles     Title (papel / grado), Clave, Origen, Uso (Liner | Medium | Liner y medium),
                  Blanco (Sí/No), RCT (número), Pesos (lb/MSF separados por coma)
  CalcParametros  Title (clave), Valor (número)
                  claves: k, tu_B, tu_C, tu_E, cal_B, cal_C, cal_E, cal_BC, cal_EB (calibres en pulgadas)
*/

export const LIST_PAPELES: string = 'CalcPapeles';
export const LIST_PARAMS: string = 'CalcParametros';

const USO_TO: Record<string, string> = { L: 'Liner', M: 'Medium', LM: 'Liner y medium' };
const USO_FROM: Record<string, string> = { 'Liner': 'L', 'Medium': 'M', 'Liner y medium': 'LM' };
const FLUTES: string[] = ['B', 'C', 'E', 'BC', 'EB'];

const HEADERS: Record<string, string> = {
  'Accept': 'application/json;odata=nometadata',
  'Content-Type': 'application/json;odata=nometadata',
  'odata-version': ''
};

interface IGrade { n: string; o: string; rct: number; w: string; u: string; wh: number }
interface IParams { k: number; grades: Record<string, IGrade>; flutes: Record<string, { tu?: number; cal: number }> }
interface IPapelItem { Id: number; Title: string; Clave: string; Origen: string; Uso: string; Blanco: boolean; RCT: number; Pesos: string }
interface IParamItem { Id: number; Title: string; Valor: number }

const PAPEL_FIELDS: string[] = [
  '<Field Type="Text" Name="Clave" StaticName="Clave" DisplayName="Clave" MaxLength="40" />',
  '<Field Type="Text" Name="Origen" StaticName="Origen" DisplayName="Origen" MaxLength="120" />',
  '<Field Type="Choice" Name="Uso" StaticName="Uso" DisplayName="Uso" Format="Dropdown"><Default>Liner</Default>' +
    '<CHOICES><CHOICE>Liner</CHOICE><CHOICE>Medium</CHOICE><CHOICE>Liner y medium</CHOICE></CHOICES></Field>',
  '<Field Type="Boolean" Name="Blanco" StaticName="Blanco" DisplayName="Blanco"><Default>0</Default></Field>',
  '<Field Type="Number" Name="RCT" StaticName="RCT" DisplayName="RCT" Decimals="3" />',
  '<Field Type="Note" Name="Pesos" StaticName="Pesos" DisplayName="Pesos (lb/MSF)" NumLines="2" RichText="FALSE" />'
];
const PARAM_FIELDS: string[] = [
  '<Field Type="Number" Name="Valor" StaticName="Valor" DisplayName="Valor" Decimals="4" />'
];

export class SharePointDataSource implements ICalcDataSource {
  public online: boolean = true;
  public note: string = '';

  constructor(private readonly client: SPHttpClient, private readonly webUrl: string) {}

  public async load(defaults: IParams): Promise<IParams> {
    const created: boolean = await this.ensureLists();
    const papeles: IPapelItem[] = await this.items<IPapelItem>(LIST_PAPELES, 'Id,Title,Clave,Origen,Uso,Blanco,RCT,Pesos');
    const params: IParamItem[] = await this.items<IParamItem>(LIST_PARAMS, 'Id,Title,Valor');
    if (!papeles.length && !params.length) {
      // Empty lists: seed them with the factory values.
      await this.save(defaults);
      this.note = created ? ' Listas creadas en este sitio con los valores de fábrica.' : ' Listas vacías: se cargaron los valores de fábrica.';
      return JSON.parse(JSON.stringify(defaults));
    }
    this.note = '';
    const p: IParams = JSON.parse(JSON.stringify(defaults));
    if (papeles.length) {
      p.grades = {};
      papeles.forEach((it) => {
        p.grades[it.Clave || ('SP' + it.Id)] = {
          n: it.Title || '', o: it.Origen || '', rct: Number(it.RCT) || 0, w: it.Pesos || '',
          u: USO_FROM[it.Uso] || 'L', wh: it.Blanco ? 1 : 0
        };
      });
    }
    params.forEach((it) => {
      const v: number = Number(it.Valor);
      if (!isFinite(v)) return;
      const key: string = it.Title;
      if (key === 'k') p.k = v;
      const m: RegExpMatchArray | null = /^(tu|cal)_(\w+)$/.exec(key);
      if (m && p.flutes[m[2]]) (p.flutes[m[2]] as Record<string, number>)[m[1]] = v;
    });
    return p;
  }

  public async save(p: IParams): Promise<boolean> {
    await this.ensureLists();
    // Papeles: upsert by Clave, delete rows no longer present.
    const existing: IPapelItem[] = await this.items<IPapelItem>(LIST_PAPELES, 'Id,Clave');
    const byKey: Record<string, number> = {};
    existing.forEach((it) => { byKey[it.Clave || ('SP' + it.Id)] = it.Id; });
    for (const key of Object.keys(p.grades)) {
      const g: IGrade = p.grades[key];
      const body: Record<string, unknown> = {
        Title: g.n, Clave: key, Origen: g.o || '', Uso: USO_TO[g.u] || 'Liner',
        Blanco: !!g.wh, RCT: Number(g.rct) || 0, Pesos: String(g.w)
      };
      if (byKey[key]) { await this.update(LIST_PAPELES, byKey[key], body); delete byKey[key]; }
      else await this.create(LIST_PAPELES, body);
    }
    for (const key of Object.keys(byKey)) await this.remove(LIST_PAPELES, byKey[key]);
    // Parámetros: upsert by Title.
    const values: Record<string, number> = { k: p.k };
    FLUTES.forEach((f) => {
      const fl: { tu?: number; cal: number } = p.flutes[f];
      if (fl.tu !== undefined && fl.tu !== null) values['tu_' + f] = fl.tu;
      values['cal_' + f] = fl.cal;
    });
    const pItems: IParamItem[] = await this.items<IParamItem>(LIST_PARAMS, 'Id,Title');
    const pById: Record<string, number> = {};
    pItems.forEach((it) => { pById[it.Title] = it.Id; });
    for (const key of Object.keys(values)) {
      const body: Record<string, unknown> = { Title: key, Valor: values[key] };
      if (pById[key]) await this.update(LIST_PARAMS, pById[key], body);
      else await this.create(LIST_PARAMS, body);
    }
    this.note = '';
    return true;
  }

  /** Creates both lists (with columns) when missing. Returns true if anything was created. */
  public async ensureLists(): Promise<boolean> {
    const a: boolean = await this.ensureList(LIST_PAPELES, 'Papeles y orígenes de la calculadora de combinaciones', PAPEL_FIELDS);
    const b: boolean = await this.ensureList(LIST_PARAMS, 'Parámetros (McKee, take-up, calibres) de la calculadora de combinaciones', PARAM_FIELDS);
    return a || b;
  }

  private listUrl(title: string): string {
    return `${this.webUrl}/_api/web/lists/getbytitle('${encodeURIComponent(title)}')`;
  }

  private async ensureList(title: string, description: string, fields: string[]): Promise<boolean> {
    const r: SPHttpClientResponse = await this.client.get(this.listUrl(title) + '?$select=Id', SPHttpClient.configurations.v1, { headers: HEADERS });
    if (r.ok) return false;
    if (r.status !== 404) throw new Error(`No se pudo leer la lista ${title} (${r.status}).`);
    const c: SPHttpClientResponse = await this.client.post(`${this.webUrl}/_api/web/lists`, SPHttpClient.configurations.v1, {
      headers: HEADERS,
      body: JSON.stringify({ Title: title, Description: description, BaseTemplate: 100, AllowContentTypes: false, ContentTypesEnabled: false })
    });
    if (!c.ok) throw new Error(`No se pudo crear la lista ${title} (${c.status}). Se necesita permiso para administrar listas en el sitio.`);
    for (const xml of fields) {
      const fr: SPHttpClientResponse = await this.client.post(this.listUrl(title) + '/fields/createfieldasxml', SPHttpClient.configurations.v1, {
        headers: HEADERS,
        body: JSON.stringify({ parameters: { SchemaXml: xml, Options: 8 } }) // 8 = AddFieldToDefaultView
      });
      if (!fr.ok) throw new Error(`No se pudo crear una columna en ${title} (${fr.status}).`);
    }
    return true;
  }

  private async items<T>(list: string, select: string): Promise<T[]> {
    const out: T[] = [];
    let url: string | undefined = this.listUrl(list) + `/items?$select=${select}&$top=5000&$orderby=Id`;
    while (url) {
      const r: SPHttpClientResponse = await this.client.get(url, SPHttpClient.configurations.v1, { headers: HEADERS });
      if (!r.ok) throw new Error(`No se pudo leer ${list} (${r.status}).`);
      const j: { value: T[]; 'odata.nextLink'?: string } = await r.json();
      out.push(...j.value);
      url = j['odata.nextLink'];
    }
    return out;
  }

  private async create(list: string, body: Record<string, unknown>): Promise<void> {
    const r: SPHttpClientResponse = await this.client.post(this.listUrl(list) + '/items', SPHttpClient.configurations.v1, { headers: HEADERS, body: JSON.stringify(body) });
    if (!r.ok) throw new Error(`No se pudo guardar en ${list} (${r.status}). ¿Tienes permiso de edición?`);
  }

  private async update(list: string, id: number, body: Record<string, unknown>): Promise<void> {
    const r: SPHttpClientResponse = await this.client.post(this.listUrl(list) + `/items(${id})`, SPHttpClient.configurations.v1, {
      headers: { ...HEADERS, 'IF-MATCH': '*', 'X-HTTP-Method': 'MERGE' }, body: JSON.stringify(body)
    });
    if (!r.ok) throw new Error(`No se pudo actualizar ${list} (${r.status}). ¿Tienes permiso de edición?`);
  }

  private async remove(list: string, id: number): Promise<void> {
    const r: SPHttpClientResponse = await this.client.post(this.listUrl(list) + `/items(${id})`, SPHttpClient.configurations.v1, {
      headers: { ...HEADERS, 'IF-MATCH': '*', 'X-HTTP-Method': 'DELETE' }
    });
    if (!r.ok) throw new Error(`No se pudo eliminar de ${list} (${r.status}).`);
  }
}
