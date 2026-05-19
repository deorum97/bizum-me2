import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { IonicModule } from '@ionic/angular';

import { EditGastoPage } from './edit-gasto.page';
import { EditGastoPageRoutingModule } from './edit-gasto-routing.module';

@NgModule({
  imports: [CommonModule, FormsModule, IonicModule, EditGastoPageRoutingModule],
  declarations: [EditGastoPage],
})
export class EditGastoPageModule {}
