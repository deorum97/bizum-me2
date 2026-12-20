import { NgModule } from '@angular/core';
import { BrowserModule } from '@angular/platform-browser';
import { RouteReuseStrategy } from '@angular/router';

import { IonicModule, IonicRouteStrategy } from '@ionic/angular';

import { AppComponent } from './app.component';
import { AppRoutingModule } from './app-routing.module';
import { getApp, initializeApp, provideFirebaseApp } from '@angular/fire/app';
import {
  browserLocalPersistence,
  getAuth,
  indexedDBLocalPersistence,
  initializeAuth,
  provideAuth,
} from '@angular/fire/auth';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentSingleTabManager,
  provideFirestore,
} from '@angular/fire/firestore';
import { getStorage, provideStorage } from '@angular/fire/storage';
import { Capacitor } from '@capacitor/core';
import { environment } from '../environments/environment';

@NgModule({
  declarations: [AppComponent],
  imports: [BrowserModule, IonicModule.forRoot(), AppRoutingModule],
  providers: [
    { provide: RouteReuseStrategy, useClass: IonicRouteStrategy },
    provideFirebaseApp(() => initializeApp(environment.firebaseConfig)),
    // La sesión se guarda en el dispositivo: no hay que iniciar sesión cada vez.
    provideAuth(() =>
      Capacitor.isNativePlatform()
        ? initializeAuth(getApp(), {
            persistence: [indexedDBLocalPersistence, browserLocalPersistence],
          })
        : getAuth(),
    ),
    // Caché persistente: los datos se pueden ver y editar sin internet
    // y se sincronizan solos cuando vuelve la conexión.
    provideFirestore(() =>
      initializeFirestore(getApp(), {
        localCache: persistentLocalCache({
          tabManager: persistentSingleTabManager(undefined),
        }),
      }),
    ),
    provideStorage(() => {
      const storage = getStorage();
      // Sin conexión no tiene sentido reintentar durante minutos:
      // las fotos quedan en cola y se suben al volver la red.
      storage.maxUploadRetryTime = 60_000;
      storage.maxOperationRetryTime = 30_000;
      return storage;
    }),
  ],
  bootstrap: [AppComponent],
})
export class AppModule {}
