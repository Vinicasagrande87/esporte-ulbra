// Teste basico do componente raiz: garante que a aplicacao consegue ser criada sem erros
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AppComponent } from './app.component';

describe('AppComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent], // componente standalone e importado diretamente, sem NgModule
      providers: [provideRouter([])], // fornece um roteador vazio, ja que o template usa router-outlet
    }).compileComponents();
  });

  it('deve criar o componente raiz', () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });
});
