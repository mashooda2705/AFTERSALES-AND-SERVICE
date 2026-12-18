/* Supabase project for the After-Sales app. The publishable key is safe in a web page:
   the access rules in schema.sql decide what each signed-in person can see and change. */
window.AS_CONFIG={
  url:'https://dgqvsrwooyriknmrbksc.supabase.co',
  key:'sb_publishable_cRk6ctKaSfsqDcakFIYS9A_HSXJzaiD',
  noLogin:true,  // set to false to switch sign-in back on
  aiAsk:'clever-task',    // Supabase name of the Ask AI function (ai-ask/index.ts)
  aiMedia:'super-handler' // Supabase name of the images/videos function (ai-media/index.ts)
};
