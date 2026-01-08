// Firebase конфигурация для Realtime Database
// Замените эти значения на ваши реальные данные из Firebase Console

window.firebaseConfig = {
  apiKey: "AIzaSyCZf0YS2LOi4W5QDdwLg30OwuHsC65a2-A",
  authDomain: "ruslankanban.firebaseapp.com",
  databaseURL: "https://ruslankanban-default-rtdb.firebaseio.com",
  projectId: "ruslankanban",
  storageBucket: "ruslankanban.firebasestorage.app",
  messagingSenderId: "38356807280",
  appId: "1:38356807280:web:bad632e7817de93a840eb5"
};

// Инструкции по настройке Firebase Realtime Database:
/*
1. Перейдите в Firebase Console: https://console.firebase.google.com/
2. Создайте новый проект или выберите существующий
3. В разделе "Build" выберите "Realtime Database"
4. Создайте базу данных в тестовом режиме
5. В настройках проекта -> Общие -> Ваши приложения -> Веб-приложение
6. Скопируйте конфигурацию и замените значения выше
7. В правилах установите:
   {
     "rules": {
       ".read": false,
       ".write": true
     }
   }
*/
