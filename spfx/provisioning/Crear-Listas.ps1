<#
  Crea las listas de la Calculadora de combinaciones de papel y carga los valores de fábrica.
  Opcional: el web part las crea solo la primera vez que lo abre alguien con permiso de administrar listas.

  Requiere PnP.PowerShell:  Install-Module PnP.PowerShell -Scope CurrentUser
  Uso:  ./Crear-Listas.ps1 -SiteUrl https://<tenant>.sharepoint.com/sites/<sitio> -ClientId <app-id-de-PnP>
#>
param(
  [Parameter(Mandatory)] [string] $SiteUrl,
  [Parameter(Mandatory)] [string] $ClientId
)
$ErrorActionPreference = 'Stop'
Connect-PnPOnline -Url $SiteUrl -Interactive -ClientId $ClientId

function Ensure-List($title, $description, $fieldsXml) {
  $list = Get-PnPList -Identity $title -ErrorAction SilentlyContinue
  if ($list) { Write-Host "Ya existe: $title"; return $false }
  New-PnPList -Title $title -Template GenericList -OnQuickLaunch:$false | Out-Null
  Set-PnPList -Identity $title -Description $description | Out-Null
  foreach ($xml in $fieldsXml) { Add-PnPFieldFromXml -List $title -FieldXml $xml | Out-Null }
  $view = Get-PnPView -List $title | Where-Object DefaultView
  $names = ($fieldsXml | ForEach-Object { ([xml]$_).Field.Name })
  Set-PnPView -List $title -Identity $view.Id -Fields (@('LinkTitle') + $names) | Out-Null
  Write-Host "Creada: $title"; return $true
}

$papeles = @(
  '<Field Type="Text" Name="Clave" StaticName="Clave" DisplayName="Clave" MaxLength="40" />',
  '<Field Type="Text" Name="Origen" StaticName="Origen" DisplayName="Origen" MaxLength="120" />',
  '<Field Type="Choice" Name="Uso" StaticName="Uso" DisplayName="Uso" Format="Dropdown"><Default>Liner</Default><CHOICES><CHOICE>Liner</CHOICE><CHOICE>Medium</CHOICE><CHOICE>Liner y medium</CHOICE></CHOICES></Field>',
  '<Field Type="Boolean" Name="Blanco" StaticName="Blanco" DisplayName="Blanco"><Default>0</Default></Field>',
  '<Field Type="Number" Name="RCT" StaticName="RCT" DisplayName="RCT" Decimals="3" />',
  '<Field Type="Note" Name="Pesos" StaticName="Pesos" DisplayName="Pesos (lb/MSF)" NumLines="2" RichText="FALSE" />'
)
$params = @('<Field Type="Number" Name="Valor" StaticName="Valor" DisplayName="Valor" Decimals="4" />')

$newP = Ensure-List 'CalcPapeles' 'Papeles y orígenes de la calculadora de combinaciones' $papeles
$newK = Ensure-List 'CalcParametros' 'Parámetros (McKee, take-up, calibres) de la calculadora de combinaciones' $params

if ($newP) {
  @(
    @{Title='AL Kraft';        Clave='AK'; Origen=''; Uso='Liner';          Blanco=$false; RCT=2;   Pesos='26,33,35,42,52,56,62,68,69,72'},
    @{Title='AL White';        Clave='AW'; Origen=''; Uso='Liner';          Blanco=$true;  RCT=2;   Pesos='33,36,56,68'},
    @{Title='American Medium'; Clave='AM'; Origen=''; Uso='Medium';         Blanco=$false; RCT=1.6; Pesos='26,33,36,41,45'},
    @{Title='Medium Baja';     Clave='MB'; Origen=''; Uso='Medium';         Blanco=$false; RCT=1.9; Pesos='33,52,56,60'},
    @{Title='FFHP';            Clave='FF'; Origen=''; Uso='Liner y medium'; Blanco=$false; RCT=1.8; Pesos='21.5,26,28.5,31,35,41,45,52,55'}
  ) | ForEach-Object { Add-PnPListItem -List 'CalcPapeles' -Values $_ | Out-Null }
}
if ($newK) {
  [ordered]@{ k=5.87; tu_B=1.32; tu_C=1.43; tu_E=1.26; cal_B=0.125; cal_C=0.16; cal_E=0.0625; cal_BC=0.285; cal_EB=0.185 }.GetEnumerator() |
    ForEach-Object { Add-PnPListItem -List 'CalcParametros' -Values @{ Title=$_.Key; Valor=$_.Value } | Out-Null }
}
Write-Host 'Listo.'
