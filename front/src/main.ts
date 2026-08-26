import { bootstrapApplication } from '@angular/platform-browser';
import { defineCustomElements } from '@ionic/core/loader';
import { appConfig } from './app/app.config';
import { AppComponent } from './app/app.component';

// Registra os componentes do Ionic (ion-app, ion-button, ion-input...) de forma direta/eager.
// Necessario porque o builder de producao do Angular (esbuild) nao e compativel com o
// mecanismo de lazy-loading via import() dinamico que o Ionic usa por padrao com o IonicModule
// classico - sem isso, os componentes ion-* ficam sem funcionar so na build de producao
// (ver github.com/ionic-team/ionic-framework/issues/27251).
defineCustomElements(window);

bootstrapApplication(AppComponent, appConfig)
  .catch((err) => console.error(err));
