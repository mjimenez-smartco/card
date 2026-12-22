import { Version } from '@microsoft/sp-core-library';
import { type IPropertyPaneConfiguration, PropertyPaneTextField, PropertyPaneDropdown } from '@microsoft/sp-property-pane';
import { BaseClientSideWebPart } from '@microsoft/sp-webpart-base';
import * as strings from 'CalculadoraPapelWebPartStrings';
import { CSS, MARKUP, mount } from './app/calcApp';
import { SharePointDataSource } from './app/spDataSource';

/** jsPDF + svg2pdf, loaded on demand (separate chunk) the first time a report is exported. */
async function loadPdfLib(): Promise<unknown> {
  const m = await import(/* webpackChunkName: 'pdf' */ 'jspdf');
  await import(/* webpackChunkName: 'pdf' */ 'svg2pdf.js');
  return m.jsPDF;
}

export interface ICalculadoraPapelWebPartProps {
  /** Site that holds the CalcPapeles / CalcParametros lists. Empty = this site. */
  listsSiteUrl: string;
  /** Default theme until the user picks one with the in-app toggle. */
  theme: 'auto' | 'light' | 'dark';
}

export default class CalculadoraPapelWebPart extends BaseClientSideWebPart<ICalculadoraPapelWebPartProps> {
  public render(): void {
    if (this.domElement.querySelector('.pcalc')) return; // already mounted; the app keeps its own state
    const style: HTMLStyleElement = document.createElement('style');
    style.textContent = CSS;
    const root: HTMLDivElement = document.createElement('div');
    root.className = 'pcalc';
    root.innerHTML = MARKUP;
    this.domElement.innerHTML = '';
    this.domElement.appendChild(style);
    this.domElement.appendChild(root);
    const webUrl: string = (this.properties.listsSiteUrl || this.context.pageContext.web.absoluteUrl).replace(/\/+$/, '');
    mount(root, { ds: new SharePointDataSource(this.context.spHttpClient, webUrl), theme: this.properties.theme || 'auto',
      pdf: loadPdfLib
    });
  }

  protected onPropertyPaneConfigurationApplied(): void {
    this.domElement.innerHTML = '';
    this.render();
  }

  protected get disableReactivePropertyChanges(): boolean {
    return true;
  }

  protected get dataVersion(): Version {
    return Version.parse('1.0');
  }

  protected getPropertyPaneConfiguration(): IPropertyPaneConfiguration {
    return {
      pages: [{
        header: { description: strings.PropertyPaneDescription },
        groups: [{
          groupName: strings.BasicGroupName,
          groupFields: [
            PropertyPaneTextField('listsSiteUrl', {
              label: strings.ListsSiteUrlLabel,
              description: strings.ListsSiteUrlDescription,
              placeholder: 'https://contoso.sharepoint.com/sites/ingenieria'
            }),
            PropertyPaneDropdown('theme', {
              label: strings.ThemeLabel,
              options: [
                { key: 'auto', text: strings.ThemeAuto },
                { key: 'light', text: strings.ThemeLight },
                { key: 'dark', text: strings.ThemeDark }
              ]
            })
          ]
        }]
      }]
    };
  }
}
