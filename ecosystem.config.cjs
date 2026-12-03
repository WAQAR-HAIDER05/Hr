module.exports = {
  apps: [
    {
      name: 'newhr-mongo',
      cwd: './',
      script: 'mongod',
      args: '--dbpath /root/newhr/.mongodb/data --port 27019 --bind_ip 127.0.0.1 --logpath /root/newhr/.mongodb/log/mongod.log',
      watch: false,
      autorestart: true,
    },
    {
      name: 'newhr-backend',
      cwd: './backend',
      script: 'npm',
      args: 'run dev',
      watch: false,
      autorestart: true,
    },
    {
      name: 'newhr-frontend',
      cwd: './frontend',
      script: 'npm',
      args: 'run dev -- --host --port 5181',
      watch: false,
      autorestart: true,
    },
  ],
};
