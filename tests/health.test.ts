import request from 'supertest';
import { StatusCodes } from 'http-status-codes';
import app from '../src/app';

describe('Health Check Route', () => {
  it('should return 200 OK and status success', async () => {
    const res = await request(app).get('/health');
    
    expect(res.status).toBe(StatusCodes.OK);
    expect(res.body.status).toBe('success');
    expect(res.body.message).toBe('Server is running');
    expect(res.body.timestamp).toBeDefined();
  });
});
