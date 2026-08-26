// Configuracao raiz da aplicacao: registra tudo que o Angular precisa para rodar
import { ApplicationConfig, provideZoneChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router'; // habilita a navegacao entre paginas
import { provideHttpClient, withInterceptors } from '@angular/common/http'; // habilita chamadas HTTP
import { provideIonicAngular } from '@ionic/angular/standalone'; // habilita os servicos internos do Ionic (config, gestos, animacoes)

import { routes } from './app.routes'; // arvore de rotas da aplicacao
import { jwtInterceptor } from './core/interceptors/jwt.interceptor'; // anexa o token em cada chamada
import { errorInterceptor } from './core/interceptors/error.interceptor'; // trata erros 401 de forma central
import { registrarIcones } from './core/icons'; // embute os SVGs dos icones usados (ver core/icons.ts)

registrarIcones(); // roda uma vez, ao carregar este modulo, antes do app renderizar qualquer ion-icon

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }), // otimiza a deteccao de mudancas do Angular
    provideRouter(routes), // registra as rotas configuradas em app.routes.ts
    provideIonicAngular({}), // registra os servicos internos do Ionic (gestos, animacoes, etc.)
    provideHttpClient(withInterceptors([jwtInterceptor, errorInterceptor])), // registra o HttpClient com os interceptors, na ordem em que devem rodar
  ],
};
