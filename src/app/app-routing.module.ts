import { NgModule } from '@angular/core';
import { PreloadAllModules, RouterModule, Routes } from '@angular/router';
import { authGuard } from './core/auth/auth.guard';

const routes: Routes = [
  {
    // Si hay sesión guardada se entra directo a los gastos;
    // si no, el guard manda al login.
    path: '',
    redirectTo: 'folder/gastos',
    pathMatch: 'full',
  },
  {
    path: 'login',
    loadChildren: () =>
      import('./login/login.module').then((m) => m.LoginPageModule),
  },
  {
    path: 'folder/:id',
    canActivate: [authGuard],
    loadChildren: () =>
      import('./folder/folder.module').then((m) => m.FolderPageModule),
  },
  {
    path: 'profile',
    canActivate: [authGuard],
    loadChildren: () =>
      import('./profile/profile.module').then((m) => m.ProfilePageModule),
  },
  {
    path: 'amigos',
    canActivate: [authGuard],
    loadChildren: () =>
      import('./amigos/amigos.module').then((m) => m.AmigosPageModule),
  },
  {
    path: '**',
    redirectTo: 'folder/gastos',
  },
];

@NgModule({
  imports: [
    RouterModule.forRoot(routes, { preloadingStrategy: PreloadAllModules }),
  ],
  exports: [RouterModule],
})
export class AppRoutingModule {}
