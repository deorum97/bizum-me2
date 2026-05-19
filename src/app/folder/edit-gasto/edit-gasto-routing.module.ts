import { NgModule } from '@angular/core';
import { Routes, RouterModule } from '@angular/router';

import { EditGastoPage } from './edit-gasto.page';

const routes: Routes = [
  {
    path: '',
    component: EditGastoPage,
  },
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class EditGastoPageRoutingModule {}
