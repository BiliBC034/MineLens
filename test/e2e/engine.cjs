// Answers like llama.cpp would, always choosing the second option: enough to walk the whole way without a model.
const http = require('node:http');

const port = Number(process.argv[process.argv.indexOf('--port') + 1]);
http
  .createServer((req, res) => {
    const send = (answer) => res.end(JSON.stringify(answer));
    if (req.url === '/health') return send({});
    if (req.url === '/props') return send({ media_marker: '<m>' });
    req.resume().on('end', () =>
      send(
        req.url === '/completion'
          ? { completion_probabilities: [{ top_logprobs: [{ token: 'B', logprob: -0.01 }] }] }
          : { choices: [{ message: { content: 'Una casa junto al río.' } }] },
      ),
    );
  })
  .listen(port, '127.0.0.1');
