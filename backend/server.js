//1. Importamos los modulos necesarios
const http = require ('http');
const mysql = require('mysql2/promise');
//Importamos la version nativa de promesas del driver para poder usar async/await de forma limpia

//2. CONFIGURACION DE LA CONEXION A MYSQL
//Creamos un "pool" de conexiones directas a la base de datos real 
const pool = mysql.createPool({
  host: 'localhost',       //Cambiar por 'db' si corre dentro de la red docker
  user: 'root',
  password:'root',
  database: 'todo_db',
  waitForConnections: true,
  connectionLimit: 10
});

//3. Creamos el servidor HTTP nativo.
const server = http.createServer(async(req,res) => {
  //Cabeseras de CORS manuales obligatorias para qur rl navegador no bloquee el live server
  res.setHeader('Access-Control-Allow-Origin','*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  //ENRUTADOR NATIVO CON CONSULTAS SQL REALES

  //RUTA 1: Obtener tareas (GET/tasks)
 if (req.url === "/tasks" && req.method === "GET") {
    try{
        const [rows] = await pool.query("SELECT * FROM tasks");

        res.writeHead(200, {"Content-Type": "application/json"});
        res.end(JSON.stringify({
            status: "success", 
            data: { tasks: row }
        }));
    } catch (error) {
        res.writeHead(200, {"Content-Type": "application/json"});
        res.end(JSON.stringify({ status: "error", message: "error en MySQL: " + error.message}));
        }
    return;
    }
    // Ruta 2: Crear tarea(post/ tasks)
    if (req.url === "/tasks" && req.method === "POST") {
        let body = "";
        //Recostruimos el flujo de datos del cuerpo (Stream data chunks)
        req.on("data", chunk => {body += chunk.toString(); });
        //Cuando el paquete se termina de armar,disparamos la insercion asicrona
        req.on('end', async () =>{
          try{
            const{ title, description, author} =JSON.parse(body);

          if(!title || !author){
            res.writeHead(400, {'Content-Type': 'application/json'});
            res.end(JSON.stringify({ status: 'error', menssage: 'Titulo y autor obligatorios'}));
            return;
          } 

           //Consulta SQL con marcadores de posiciones (?)para pasar los datos de forma limpia

          const sql = 'INSERT INTO tasks (title, description, author, is_completed) VALUES (?, ?, ?, 0)';
          const [result] = await pool.query(sql, [title,description || null,author]);

           //COnstruimos el objeto de respuesta usandp ID auto_incremental que genero MYSQL
          const newTask = {
            id: result.insertId,
            title,
            description: description || null,
            author,
            is_completed: 0
          };

          res.writeHead(201, { 'Content-Type': 'application/json'});
          res.end(JSON.stringify({ status: 'success', data:{ task: newTask } }));
          }catch (error) {
            res.writeHead(500, {'Content-Type': 'application/json'});
            res.end(JSON.stringify({ status: 'error', menssage: 'Fallo al insertar: '+ error.message}));
          }
        });
        return;
    } 

});

// RUTA : ACTUALIZAR TAREA EXISTENTE(PUT/ TASKS/: id)

if (req.url.startsWith('/tasks/') && req.method === 'PUT') {
  const urlParts = req.url.split('/');
  const taskId = parseInt(urlParts[2]);

  let body = '';
  req.on('data', chunk => { body += chunk.toString(); });

  req.on('end', async () => {
    try{
      const {title, description, is_completed, author} = JSON.parse(body);

      const[rows] = await pool.query ('SELECT author FROM tasks WHERE id = ?', [taskId]);

      if (rows.length ===0){
        res.writeHead(404, { 'Content-Type': 'application/json'});
        res.end(JSON.stringify({ status: 'error', message: 'La tarea no existe' }));
        return;
      }

      if (rows[0].author !== author){
        res.writeHead(403, { 'Content-Type': 'application/json'});
        res.end(JSON.stringify({ status: 'error', message: `No autorizado. La tarea es de
      ${rows[0].author}`}));
      return;
      }
      
      const sql = 'UPDATE tasks SET title = ?, description = ?, is_completed = ? where id =?';
      await pool.query(sql,[title, description || null, is_completed, taskId]);
      res.writeHead(200, { 'Content-Type': 'application/json'});
        res.end(JSON.stringify({ status: 'success', data:null}));
    } catch(error){
      res.writeHead(500, { 'Content-Type': 'application/json'});
      res.end(JSON.stringify({ status: 'error', menssage: 'error en mysql:'+ error.menssage}));
    }
  });
  return;
}

//ruta 4: Eliminar tarea (DELTE/tasks/:id)
if (req.url.startsWith('/tasks/') && req.method === 'DELETE') {
  const urlParts = req.url.split('/');
  const taskId = parseInt(urlParts[2]);

  let body = '';
  req.on('data', chunk => {body += chunk.toString();});

  req.on('end', async () => {
    try{
      const {author} = JSON.parse(body);

      const [rows] = await pool.query('sELECT author FROM tasks WHERE id = ?', [taskId]);

      if (rows.length === 0){
        res.writeHead(404, { 'Content-Type': 'application/json'});
        res.end(JSON.stringify({ status: 'error', message: 'La tarea no existe' }));
        return;
      } 

      const task = rows[0];

      if (task.author !== author){
        res.writeHead(403, { 'Content-Type': 'application/json'});
        res.end(JSON.stringify({ status: 'error', message: `No autorizado. La tarea es de ${task.author}` }));
        return;
      }

      await pool.query('DELETE FROM tasks WHERE id = ?', [taskId]);
      res.writeHead(200, { 'Content-Type': 'application/json'});
      res.end(JSON.stringify({ status: 'success', data: null }));
    } catch (error) {
      res.writeHead(500, { 'Content-Type': 'application/json'});
      res.end(JSON.stringify({ status: 'error', message: 'Fallo al eliminar la DB' + error.message }));
    }
  });
  return;
}

//404 - ruta no encontrada
res.writeHead(404, { 'Content-Type': 'application/json'});
res.end(JSON.stringify({ status: 'error', message: 'Endpoint no encontrado' }));

const PORT = 3000;
server.listen(PORT, () => {
  console.log(`Servidor vanilla con MYSQL real corriendo en http://localhost:${PORT}`);
});