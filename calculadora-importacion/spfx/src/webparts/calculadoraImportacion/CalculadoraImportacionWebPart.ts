import { Version } from '@microsoft/sp-core-library';
import type { IPropertyPaneConfiguration } from '@microsoft/sp-property-pane';
import { BaseClientSideWebPart } from '@microsoft/sp-webpart-base';
import { mountCalculator } from '../../shared/calculator';

export interface ICalculadoraImportacionWebPartProps {}

export default class CalculadoraImportacionWebPart extends BaseClientSideWebPart<ICalculadoraImportacionWebPartProps> {
  private _dispose: (() => void) | undefined;

  public render(): void {
    if (this._dispose) return;
    this._dispose = mountCalculator(this.domElement);
  }

  protected onDispose(): void {
    if (this._dispose) this._dispose();
  }

  protected get dataVersion(): Version {
    return Version.parse('1.0');
  }

  protected getPropertyPaneConfiguration(): IPropertyPaneConfiguration {
    return { pages: [] };
  }
}
