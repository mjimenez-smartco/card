import { Version } from '@microsoft/sp-core-library';
import { type IPropertyPaneConfiguration, PropertyPaneDropdown } from '@microsoft/sp-property-pane';
import { BaseClientSideWebPart } from '@microsoft/sp-webpart-base';
import { mountCalculator, type Theme } from '../../shared/calculator';
import * as strings from 'CalculadoraImportacionWebPartStrings';

export interface ICalculadoraImportacionWebPartProps {
  theme: Theme;
}

export default class CalculadoraImportacionWebPart extends BaseClientSideWebPart<ICalculadoraImportacionWebPartProps> {
  private _app: ReturnType<typeof mountCalculator> | undefined;

  public render(): void {
    const theme = this.properties.theme || 'auto';
    if (this._app) { this._app.setDefaultTheme(theme); return; }
    this._app = mountCalculator(this.domElement, { theme });
  }

  protected onDispose(): void {
    if (this._app) this._app.dispose();
  }

  protected get dataVersion(): Version {
    return Version.parse('1.0');
  }

  protected getPropertyPaneConfiguration(): IPropertyPaneConfiguration {
    return {
      pages: [{
        header: { description: strings.PropertyPaneDescription },
        groups: [{
          groupName: 'Apariencia',
          groupFields: [PropertyPaneDropdown('theme', {
            label: 'Tema predeterminado',
            options: [
              { key: 'auto', text: 'Automático (según el sistema)' },
              { key: 'light', text: 'Claro' },
              { key: 'dark', text: 'Oscuro' }
            ],
            selectedKey: 'auto'
          })]
        }]
      }]
    };
  }
}
